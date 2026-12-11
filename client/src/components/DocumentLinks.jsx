import { useId } from "react";
import "./DocumentLinks.css";

function LinkRow({ item, copyKey, copiedMap, onCopy, onCopySuccess, CopyButton: copyButton }) {
  const CopyButton = copyButton;
  const marked = new Set(item.marks);
  return (
    <li className="document-links__item">
      <div className="document-links__line">
        <div className="document-links__address" dir="ltr">
          {marked.size ? item.text.split("").map((char, index) =>
            marked.has(index) ? <mark key={index}>{char}</mark> : char) : item.text}
        </div>
        <CopyButton label="Скопировать ссылку" copied={Boolean(copiedMap?.[copyKey])}
          disabled={!item.text || /\s/u.test(item.text)} onClick={async () => {
            if (await onCopy(copyKey, item.text) === true) onCopySuccess?.();
          }} />
      </div>
    </li>
  );
}

export default function DocumentLinks({ items, documentId, copiedMap, onCopy, onCopySuccess, CopyButton, formatted }) {
  const titleId = useId();
  const rows = <ul className="document-links__list" aria-label={formatted ? undefined : "Ссылки"}>
    {items.map((item, index) => <LinkRow key={`${index}-${item.text}`} item={item} copyKey={`document-link-${documentId}-${index}`}
      copiedMap={copiedMap} onCopy={onCopy} onCopySuccess={onCopySuccess} CopyButton={CopyButton} />)}
  </ul>;
  return formatted ? <section className="document-links" aria-labelledby={titleId}>
    <h3 id={titleId}>Ссылки:</h3>
    {rows}
  </section> : rows;
}
