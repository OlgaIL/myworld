export default function DocumentPageLoading({ onBack }) {
  return (
    <main className="document-page">
      <button className="document-page__back" type="button" onClick={onBack}>Назад к списку</button>
      <p role="status">Загружаем документ…</p>
    </main>
  );
}
