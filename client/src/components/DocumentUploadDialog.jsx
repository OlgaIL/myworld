import DocumentActionDialog from "./DocumentActionDialog";

export default function DocumentUploadDialog({upload}) {
  if(!upload.selection)return null;
  const {selection,chooseMode,confirmUpload,clearSelection,processCount,balance,exceedsPageLimit,exceedsBatchLimit,removeItem}=upload;
  const standalone=!selection.context.mode;
  const count=selection.items.length;
  const multiple=count>1;
  const later=count-processCount;
  const label=processCount===0?"Сохранить фото без обработки":`Загрузить ${count} фото`;
  return <DocumentActionDialog title={standalone?(multiple?"Как загрузить фотографии?":"Загрузить фото"):selection.mode==="replace"?"Заменить фото":"Добавить страницы"} onClose={clearSelection} scrollBody bodyLabel="Выбранные фотографии" footer={<>
    <button className="confirm-modal__button confirm-modal__button--secondary" onClick={clearSelection}>Отмена</button>
    <button className="confirm-modal__button" disabled={exceedsPageLimit||exceedsBatchLimit} onClick={confirmUpload}>{label}</button>
  </>}><p>Выбрано фото: <strong>{count}</strong>. 1 фото — 1 обработка.</p>
    {later>0&&<p role="status" className="document-upload-notice">{processCount>0
      ? <>
        Сохраним все фото.<br />
        Сейчас доступно обработок: <strong>{processCount}</strong>.<br />
        Начнём с первого фото. Фото, на которые не хватит обработок (до {later}), можно обработать после пополнения пакета.
      </>
      : <>Сохраним фото в архиве. {balance===0?"Обработки закончились. Пополните пакет, чтобы обработать фото.":"Обработку можно будет запустить позже."}</>}</p>}
    {standalone&&multiple&&<div className="document-upload-modes">
      <label>
        <input type="radio" name="upload-mode" checked={selection.mode==="separate"} onChange={()=>chooseMode("separate")} />
        <span>Отдельные документы (одно фото — один документ)</span>
      </label>
      <label>
        <input type="radio" name="upload-mode" checked={selection.mode==="group"} onChange={()=>chooseMode("group")} />
        <span>Страницы одного документа (все фото — в один документ и можно скопировать весь текст в один клик)</span>
      </label>
    </div>}
    <div className="document-upload-thumbnails">{selection.items.map((item,index)=><figure key={item.name}>
      <img src={item.url} alt={`Фото ${index+1}`} />
      <button type="button" className="document-upload-thumbnail-remove" aria-label={`Убрать фото ${index+1} из выбора`} onClick={()=>removeItem(item.name)}>×</button>
      <figcaption>{index+1}</figcaption>
    </figure>)}</div>
    {selection.mode!=="separate"&&<p className={exceedsPageLimit?"document-upload-page-limit--exceeded":undefined} role={exceedsPageLimit?"alert":undefined}>
      {exceedsPageLimit&&<strong aria-hidden="true">!&nbsp;</strong>}
      Максимум — <strong>{upload.pageLimit}</strong> страниц в одном документе.
      {exceedsPageLimit&&<strong aria-hidden="true">&nbsp;!</strong>}
    </p>}
    {exceedsBatchLimit&&<p className="document-improvement__error" role="alert">За одну загрузку можно выбрать до {upload.batchLimit} фото.</p>}
  </DocumentActionDialog>;
}
