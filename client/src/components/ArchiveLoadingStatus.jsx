export default function ArchiveLoadingStatus() {
  return (
    <div className="packages-loading-status" role="status">
      <span className="gallery__upload-spinner upload-status-spinner" aria-hidden="true" />
      <span>Загружаем страницу…</span>
    </div>
  );
}
