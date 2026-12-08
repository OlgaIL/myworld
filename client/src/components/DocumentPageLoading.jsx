export default function DocumentPageLoading({ onBack }) {
  return (
    <main className="document-page">
      <button className="document-page__back" type="button" onClick={onBack}>Назад к списку</button>
      <p className="document-page__empty cabinet-archive-loading" role="status">
        <span className="gallery__upload-spinner upload-status-spinner" aria-hidden="true" />
        <span>Загружаем документ…</span>
      </p>
    </main>
  );
}
