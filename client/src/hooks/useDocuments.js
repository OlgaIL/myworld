import { useCallback, useEffect, useRef, useState } from "react";
import { listDocuments, deleteDocuments } from "../services/documentsApi";
import { getPhotoUrl } from "../services/api";
import { documentUploadView } from "../utils/documentUploadProgress";
import { processingBalance } from "../utils/processingBudget";

export function archiveDocumentPhotos(documents,photos,session=null,user=null) {
  if(!documents)return [];
  const byName=new Map(photos.map(p=>[p.name,p]));
  return documents.map(doc=>{
    const cover=byName.get(doc.coverFilename)||{};
    const counts=doc.statusCounts||{};
    const status=counts.processing?"processing":counts.processed===doc.pageCount?"processed":counts.processed||counts.recognized?"recognized":Object.keys(counts)[0]||"uploaded";
    const progress=documentUploadView(doc,(doc.searchPages||[]).map(p=>({...p,status:p.status||byName.get(p.filename)?.status})),session);
    const waitingForCredits = Boolean(user && processingBalance(user)===0 && counts.uploaded && !progress.active);
    return {...cover,...doc,uploadView:progress,waitingForCredits,name:`d-${doc.id}`,documentId:doc.id,coverName:doc.coverFilename,url:doc.coverUrl||cover.url||getPhotoUrl(doc.coverFilename),
      status,createdAt:doc.archiveAt,searchText:doc.searchPages?.map(p=>[p.title,p.summary,p.text,p.cleanText,...(p.tags||[])].join(" ")).join(" ")||""};
  });
}
// Only reuse the last authenticated archive in this browser document.
let lastArchive;

function previousArchive(userId) {
  return lastArchive && lastArchive.userId === userId ? lastArchive.documents : null;
}

export function useDocuments(userId, onSessionExpired) {
  const [documents,setDocuments]=useState(() => previousArchive(userId));
  const [error,setError]=useState("");
  const generation=useRef(0),docsRef=useRef(documents || []);
  const readSequence=useRef(0);
  const invalidate=useCallback(()=>{generation.current+=1;},[]);
  const reloadDocuments=useCallback(async()=>{
    if(!userId)return [];
    const current=generation.current;
    const sequence=++readSequence.current;
    try {
      const { documents: loaded } = await listDocuments();
      if (current === generation.current && sequence === readSequence.current) {
        lastArchive = { userId, documents: loaded };
        docsRef.current = loaded;
        setDocuments(loaded);
        setError("");
      }
      return loaded;
    } catch (error) {
      if (current === generation.current && sequence === readSequence.current && [401, 403].includes(error.response?.status)) {
        if (error.response?.status === 401) onSessionExpired?.();
        if (lastArchive?.userId === userId) lastArchive = null;
        docsRef.current = [];
        setDocuments(null);
        setError("Не удалось загрузить документы. Обновите страницу.");
      }
      throw error;
    }
  },[userId, onSessionExpired]);
  useEffect(() => {
    invalidate();
    const previous = previousArchive(userId);
    if (lastArchive?.userId !== userId) lastArchive = null;
    docsRef.current = previous || [];
    setDocuments(previous);
    setError("");
    return invalidate;
  }, [userId, invalidate]);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    reloadDocuments().catch(() => {
      if (active) setError("Не удалось загрузить документы. Обновите страницу.");
    });
    return () => { active = false; };
  }, [userId, reloadDocuments]);
  useEffect(()=>{if(!userId)return;const timer=setInterval(()=>reloadDocuments().catch(()=>{}),10000);return()=>clearInterval(timer);},[userId,reloadDocuments]);
  async function removeDocuments(names,onProgress=()=>{}) {
    const selected=new Set(names),sources=docsRef.current.filter(d=>selected.has(`d-${d.id}`));
    const result={deleted:[],missing:names.filter(n=>!sources.some(d=>`d-${d.id}`===n)),failed:[],cleanupPending:false};
    let chunk=[],pageCount=0,done=0;
    async function flush(){
      if(!chunk.length)return;
      const answer=await deleteDocuments({operationId:crypto.randomUUID(),documents:chunk.map(d=>({id:d.id,expectedVersion:d.structureVersion}))});
      result.deleted.push(...answer.deleted.map(id=>`d-${id}`));result.missing.push(...answer.missing.map(id=>`d-${id}`));
      result.failed.push(...answer.failed.map(f=>({name:`d-${f.id}`,code:f.code})));result.cleanupPending||=answer.cleanupPending;
      done+=chunk.length;onProgress(done);chunk=[];pageCount=0;
    }
    try{for(const doc of sources){if(chunk.length===100||pageCount+doc.pageCount>500)await flush();chunk.push(doc);pageCount+=doc.pageCount;}await flush();}
    catch(error){result.failureCode=error.response?.data?.error||"DELETE_CONFIRMATION_UNAVAILABLE";}
    await reloadDocuments();return result;
  }
  return {documents,error,reloadDocuments,removeDocuments};
}
