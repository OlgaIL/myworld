import { getAiUnavailableMessage, getTextQualityMeta } from "../constants/documentStatuses";
import { getDocumentDisplayTitle } from "../utils/documentTitle";
import DocumentTextVariants, { CopyButton } from "./DocumentTextVariants";
import DocumentScreenStyles from "./DocumentScreenStyles";
import DocumentProviderRequests from "./DocumentProviderRequests";

export default function DocumentResult({
  info, embedded = false, copiedMap, onCopy, retryAction, textOverride, providerRequests, ...variantProps
}) {
  const enrichmentPending = info.status === "recognized"
    || (info.status === "error" && Boolean(info.text?.trim()) && info.error === "Yandex GPT failed");

  return (
    <>
      <DocumentScreenStyles />
      {!embedded && (
        <>
          <div className="document-page__field">
            <h2>{getDocumentDisplayTitle(info)}</h2>
            {info.title && (
              <CopyButton
                label="Скопировать название"
                guideLabel={"Копировать\nзаголовок"}
                guideAtTail
                copied={Boolean(copiedMap?.title)}
                onClick={() => onCopy("title", info.displayTitle || info.title)}
              />
            )}
          </div>
          <DocumentProviderRequests requests={providerRequests} />
          {info.summary && (
            <div className="document-page__field">
              <p className="document-page__summary">{info.summary}</p>
              <CopyButton
                label="Скопировать краткое описание"
                guideLabel={"Копировать\nописание"}
                guidePlacement="below"
                copied={Boolean(copiedMap?.summary)}
                onClick={() => onCopy("summary", info.summary)}
              />
            </div>
          )}
        </>
      )}
      {(info.notes || info.status === "recognized") && (
        <p className="gallery__ai-note">
          {info.status === "recognized" ? getAiUnavailableMessage(info.error) : info.notes}
        </p>
      )}
      {enrichmentPending && retryAction}
      {textOverride ?? (
        <DocumentTextVariants
          {...variantProps}
          info={info}
          textQualityMeta={getTextQualityMeta(info.textQuality)}
          copiedMap={copiedMap}
          onCopy={onCopy}
          promoteTitle={!embedded}
          enrichmentPending={enrichmentPending}
        />
      )}
    </>
  );
}
