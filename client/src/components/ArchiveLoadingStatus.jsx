export default function ArchiveLoadingStatus() {
  return (
    <p className="document-page__empty cabinet-archive-loading" role="status">
      <span className="gallery__upload-spinner upload-status-spinner" aria-hidden="true" />
      <span>Загружаем архив…</span>
    </p>
  );
}
