import UploadZone from "./UploadZone";

function CabinetEmptyState({ uploading, uploadMessage, onUpload, uploadAreaRef }) {
  return (
    <section className="cabinet-empty-state" ref={uploadAreaRef}>
      <UploadZone
        title="Загрузите фото или PDF"
        actionLabel="Выбрать файлы"
        description={<>Распознаем текст с конспектов, заметок и документов.<br />Страницы одного документа или отдельные документы. 1 фото — 1 обработка.</>}
        formatsLabel="JPEG, PNG, WebP, HEIC/HEIF, PDF до 10 МБ"
        statusMessage={uploadMessage}
        uploading={uploading}
        disabled={uploading}
        onUpload={onUpload}
      />
    </section>
  );
}

export default CabinetEmptyState;
