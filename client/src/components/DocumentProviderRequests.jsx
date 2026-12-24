const privateClass = "document-page__provider-requests inspectletIgnore ym-hide-content";

export default function DocumentProviderRequests({ requests }) {
  if (requests === undefined) return null;
  if (requests === null) return <p className={privateClass}>Запросы к провайдерам · нет данных</p>;

  const { googleOcr, timewebFormatting, timewebFollowup, partial } = requests;
  const timeweb = timewebFormatting + timewebFollowup;
  return <p className={privateClass}>
    <span>Google OCR — <strong>{googleOcr}</strong></span>
    <span>Timeweb — <strong>{timeweb}</strong> (оформление {timewebFormatting}, уточнения {timewebFollowup})</span>
    <span>Всего — <strong>{googleOcr + timeweb}</strong></span>
    {partial && <span>Данные неполные</span>}
  </p>;
}
