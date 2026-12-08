import { useEffect, useRef, useState } from "react";
import { prepareImageForUpload } from "../utils/prepareImageForUpload";
import { processingBalance, processSavedPhotosInOrder } from "../utils/processingBudget";
import { beginUpload, storeUploadItem, getUpload, closeUpload, documentErrorMessage } from "../services/documentsApi";
import { trackGoal } from "../services/analytics";
import { restoreDocumentTables } from "../services/api";
import { DOCUMENT_PAGE_LIMIT, DOCUMENT_UPLOAD_BATCH_LIMIT } from "../../../shared/documentLimits.mjs";

function selectionLimits(selection) {
  const selectedCount = selection?.items.length ?? 0;
  const existingCount = selection?.context.existingPages ?? 0;
  return {
    exceedsBatchLimit: selectedCount > DOCUMENT_UPLOAD_BATCH_LIMIT,
    exceedsPageLimit: selection?.mode !== "separate" && selectedCount + existingCount > DOCUMENT_PAGE_LIMIT,
  };
}

export function useDocumentUpload({user,reloadPhotos,reloadUser,batchContext,onDocumentCreated,onPageReady,onUploadStarted}) {
  const [selection,setSelection]=useState(null),[uploading,setUploading]=useState(false),[uploadMessage,setUploadMessage]=useState("");
  const [pendingPhotos,setPendingPhotos]=useState([]),[error,setError]=useState("");
  const [activeUpload,setActiveUpload]=useState(null);
  const [session,setSession]=useState(null);
  const [autoTables, setAutoTables] = useState(() => ({ pending: new Set(), revision: 0 }));
  const tableQueue = useRef([]);
  const activeTable = useRef(null);
  const inFlight=useRef(false),urls=useRef(new Set());
  const pdfPreparation=useRef(null);
  useEffect(() => {
    const objectUrls = urls.current;
    const queuedTables = tableQueue.current;
    return () => {
      queuedTables.length = 0;
      pdfPreparation.current?.abort();
      for (const url of objectUrls) URL.revokeObjectURL(url);
      objectUrls.clear();
    };
  }, []);
  const balance = processingBalance(user);
  function queueTableRestore(filename, result) {
    if (result.autoRestoreTable !== true) return;
    tableQueue.current.push(filename);
    setAutoTables(current => ({ ...current, pending: new Set(current.pending).add(filename) }));
    drainTableQueue();
  }
  function drainTableQueue() {
    // Recognition takes an exclusive account lock. Start queued tables
    // after the upload batch, and give new uploads priority over the queue.
    if (inFlight.current || activeTable.current) return;
    const filename = tableQueue.current.shift();
    if (!filename) return;
    activeTable.current = restoreDocumentTables(filename, { automatic: true }).catch(() => {
      // The processed text remains available, with retries in Tables.
    }).then(async () => {
      await Promise.allSettled([reloadPhotos(), reloadUser()]);
      setAutoTables(current => {
        const pending = new Set(current.pending);
        pending.delete(filename);
        return { pending, revision: current.revision + 1 };
      });
      activeTable.current = null;
      drainTableQueue();
    });
  }
  function clearSelection(){if(inFlight.current)return;setSelection(null);setSession(null);setError("");for(const url of urls.current)URL.revokeObjectURL(url);urls.current.clear();}
  function makeUploadItems(files) {
    return files.map((file, index) => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      return { file, url, name: `pending-${crypto.randomUUID()}`, ordinal: index + 1 };
    });
  }

  function selectFiles(files, context, pdf = false) {
    const items = makeUploadItems(files);
    const mode = context.mode || (items.length === 1 ? "separate" : "group");
    const nextSelection = { items, mode, context, pdf };
    if (items.length === 1 && balance > 0 && user.processingAllowed !== false) void startUpload(nextSelection);
    else setSelection(nextSelection);
  }

  function handleUpload(event,context={}){
    const files=Array.from(event.target.files||[]);event.target.value="";
    if(!files.length||inFlight.current||!user)return;
    if (!context.mode && files.some((file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name))) {
      if (files.length === 1) return handlePdfUpload(files[0]);
      clearSelection();
      setError("Выберите один PDF отдельно от других файлов.");
      return;
    }
    clearSelection();
    selectFiles(files, context);
    if(files.length>1)trackGoal("account_batch_selected",{source:batchContext?.source||"cabinet_upload",placement:batchContext?.placement||"cabinet",file_count:files.length});
  }
  async function handlePdfUpload(file) {
    if (!file || inFlight.current || !user) return;
    clearSelection();
    inFlight.current = true;
    const controller = new AbortController();
    pdfPreparation.current = controller;
    setUploading(true);
    setUploadMessage("Открываем PDF…");

    let pages;
    try {
      const { preparePdfPages } = await import("../utils/preparePdfPages").catch((error) => {
        throw new Error("Не удалось запустить загрузку PDF. Обновите страницу и попробуйте снова.", { cause: error });
      });
      pages = await preparePdfPages(file, {
        signal: controller.signal,
        onProgress: (page, total) => setUploadMessage(`Подготавливаем страницу PDF ${page} из ${total}…`)
      });
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message);
    } finally {
      pdfPreparation.current = null;
      inFlight.current = false;
      if (!controller.signal.aborted) {
        setUploading(false);
        setUploadMessage("");
      }
    }
    if (pages && !controller.signal.aborted) selectFiles(pages, {}, true);
    if (!controller.signal.aborted) drainTableQueue();
  }

  function chooseMode(mode){setSelection(s=>({...s,mode}));}
  function removeItem(name) {
    if (inFlight.current || !selection) return;
    const selected = selection.items.find(item => item.name === name);
    if (!selected) return;
    const items = selection.items.filter(item => item !== selected).map((item, index) => ({...item, ordinal: index + 1}));
    URL.revokeObjectURL(selected.url);
    urls.current.delete(selected.url);
    setSelection(items.length ? { ...selection, items,
      mode: !selection.context.mode && items.length === 1 ? "separate" : selection.mode } : null);
  }
  const {exceedsPageLimit,exceedsBatchLimit}=selectionLimits(selection);
  const processCount = user?.processingAllowed === false ? 0 : Math.min(selection?.items.length || 0, balance);
  function confirmUpload(){return startUpload(selection);}
  async function startUpload(current){
    if(!current||inFlight.current)return;
    const limits=selectionLimits(current);
    if(limits.exceedsBatchLimit||limits.exceedsPageLimit){setSelection(current);return;}
    inFlight.current=true;setUploading(true);setError("");
    setSelection(null);
    const items=current.items.map(i=>({name:i.name,url:i.url,itemId:crypto.randomUUID(),ordinal:i.ordinal,phase:"queued"}));
    setSession({mode:current.mode,documentId:current.context.targetDocumentId,active:true,updatedAt:Date.now(),items});
    const updateItem=(name,changes)=>setSession(prev=>({...prev,updatedAt:Date.now(),items:prev.items.map(i=>i.name===name?{...i,...changes}:i)}));
    if(current.mode==="group")onUploadStarted?.();
    setPendingPhotos(current.items.map((i,index)=>({...i,isPendingUpload:true,uploadMessage:index?"Ожидает загрузки…":"Подготавливаем фото…"})));
    setActiveUpload({pendingName:current.items[0].name,url:current.items[0].url,documentId:current.context.targetDocumentId,
      phase:"preparing",label:"Подготавливаем фото…"});
    let batch=null,finished=false,currentItem=null;
    try{
      setUploadMessage("Подготавливаем фотографии…");
      // Freeze metadata only after the existing preparation step (HEIC/resize/
      // EXIF conversion). The server compares the exact transmitted bytes.
      const prepared=[];
      for(const [index,item] of current.items.entries()){
        currentItem=item;updateItem(item.name,{phase:"preparing"});
        prepared.push({...item,file:await prepareImageForUpload(item.file),itemId:items[index].itemId});
        updateItem(item.name,{phase:"queued"});
      }
      if (activeTable.current) {
        setUploadMessage("Завершаем сборку предыдущей таблицы…");
        await activeTable.current;
      }
      const body={batchId:crypto.randomUUID(),mode:current.mode,...current.context,
        items:prepared.map((i,index)=>({itemId:i.itemId,ordinal:index+1,name:i.file.name,size:i.file.size,mimeType:i.file.type}))};
      try{batch=await beginUpload(body);}catch(startError){batch=await getUpload(body.batchId).catch(()=>null);if(!batch)throw startError;}
      setSession(prev=>({...prev,batchId:batch.batchId}));
      const savedPages = [];
      for(const [index,item] of prepared.entries()){
        currentItem=item;updateItem(item.name,{phase:"uploading"});
        const uploadLabel=prepared.length===1?"Загружаем фото…":`Загружаем фото ${index+1} из ${prepared.length}…`;
        setUploadMessage(uploadLabel);
        setActiveUpload({pendingName:item.name,url:item.url,documentId:batch.targetDocumentId||current.context.targetDocumentId,
          phase:"uploading",label:uploadLabel});
        setPendingPhotos(prev=>prev.map(p=>p.name===item.name?{...p,uploadMessage:uploadLabel}:p));
        let stored;
        try{stored=await storeUploadItem(batch.batchId,item.itemId,item.file);}
        catch(uploadError){
          // A lost response can still mean COMMIT succeeded. Read its slot;
          // never POST a fresh key or run recognition twice automatically.
          const saved=await getUpload(batch.batchId).catch(()=>null);
          if(saved?.items.find(i=>i.itemId===item.itemId)?.state!=="stored")throw uploadError;
          stored=saved;
        }
        batch=stored;const saved=stored.items.find(i=>i.itemId===item.itemId);
        if(!saved?.filename)throw new Error("UPLOAD_CONFIRMATION_UNAVAILABLE");
        const pageProgress={pendingName:item.name,url:item.url,documentId:saved.documentId,pageId:saved.photoId,filename:saved.filename};
        savedPages.push({ ...pageProgress, item, position: saved.position, index });
        setSession(prev=>({...prev,updatedAt:Date.now(),documentId:current.mode==="separate"?null:saved.documentId,
          items:prev.items.map(i=>i.name===item.name?{...i,filename:saved.filename,pageId:saved.photoId,phase:"done",status:"uploaded"}:i)}));
        setActiveUpload({...pageProgress,phase:"stored",label:""});
        setPendingPhotos(prev=>prev.map(p=>p.name===item.name?{...p,serverName:saved.filename,uploadMessage:"Фото сохранено."}:p));
        if(current.mode!=="separate")onPageReady?.(saved.documentId,saved.photoId,{first:index===0});
      }
      // A failed recognition request must not leave later selected files unsaved.
      const [, refreshed] = await Promise.allSettled([reloadPhotos(), reloadUser()]);
      currentItem = null;
      const pageTotal=current.mode==="replace"?current.context.documentPageCount:current.mode==="append"?current.context.existingPages+prepared.length:prepared.length;
      await processSavedPhotosInOrder(savedPages, refreshed.status === "fulfilled" ? refreshed.value : user, {
        beforePage({item,index,position,...pageProgress}) {
          currentItem=item;
          const label=current.mode==="separate"?(prepared.length===1?"Обрабатываем фото…":`Обрабатываем фото ${index+1} из ${prepared.length}…`)
            :`Обрабатываем страницу ${position}${pageTotal?` из ${pageTotal}`:""}…`;
          updateItem(item.name,{phase:"processing"});
          setActiveUpload({...pageProgress,phase:"processing",label});
          setUploadMessage(label);
          setPendingPhotos(prev=>prev.map(p=>p.name===item.name?{...p,uploadMessage:label}:p));
          if(current.mode!=="separate")onPageReady?.(pageProgress.documentId,pageProgress.pageId,{first:false});
        },
        async afterPage({item,...pageProgress},result) {
          updateItem(item.name,{phase:"done",status:result.status||"recognized"});
          queueTableRestore(pageProgress.filename, result);
          if(result.status==="processed"){
            trackGoal("account_upload_success",{source:"cabinet_upload",...(prepared.length>1?{file_count:prepared.length,batch_source:batchContext?.source||"cabinet_upload",batch_placement:batchContext?.placement||"cabinet"}:{})});
            try{const ordinal=Number(sessionStorage.getItem("word2you_post_auth_follow_up")||0);if(ordinal>0){sessionStorage.removeItem("word2you_post_auth_follow_up");trackGoal("post_auth_follow_up_processing_success",{source:"post_auth_next_step",processing_ordinal:ordinal});}}catch{ /* Optional analytics storage. */ }
          }
          setActiveUpload({...pageProgress,phase:"stored",label:""});
          await Promise.allSettled([reloadPhotos(),reloadUser()]);
          setPendingPhotos(prev=>prev.filter(p=>p.name!==item.name));
        }
      });
      batch=await closeUpload(batch.batchId);finished=true;
      if(!onPageReady&&current.mode!=="separate"&&batch.targetDocumentId)onDocumentCreated?.(batch.targetDocumentId);
    }catch(uploadError){
      const message=documentErrorMessage(uploadError);setError(message);
      if(currentItem)updateItem(currentItem.name,{phase:uploadError.response?"failed":"interrupted",message});
    }
    finally{
      if(batch&&!finished)await closeUpload(batch.batchId).catch(()=>{});
      await Promise.allSettled([reloadPhotos(),reloadUser()]);
      setSession(prev=>prev?{...prev,active:false,items:prev.items.map(i=>["queued","preparing","uploading","processing"].includes(i.phase)?{...i,phase:i.filename?"done":"not_started"}:i)}:prev);
      setPendingPhotos([]);
      setActiveUpload(null);setUploading(false);setUploadMessage("");inFlight.current=false;
      drainTableQueue();
    }
  }
  return {selection,uploading,uploadMessage,pendingPhotos,activeUpload,session,autoTables,error,processCount,balance,exceedsPageLimit,exceedsBatchLimit,pageLimit:DOCUMENT_PAGE_LIMIT,batchLimit:DOCUMENT_UPLOAD_BATCH_LIMIT,handleUpload,chooseMode,confirmUpload,clearSelection,removeItem};
}
