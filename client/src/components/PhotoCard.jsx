import { memo } from "react";
import { Link } from "react-router-dom";
import { getAiUnavailableMessage, getPhotoStatusMeta, NO_PROCESSING_CREDITS_MESSAGE, NO_PROCESSING_CREDITS_STATUS } from "../constants/documentStatuses";
import { getImprovementRequestStatusMeta } from "../constants/improvementRequestStatuses";
import HourglassIcon from "./HourglassIcon";
import { DocumentUploadProgress } from "./DocumentUploadProgress";
import UploadPreviewActivity from "./UploadPreviewActivity";

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12" />
      <path d="M18 6l-12 12" />
    </svg>
  );
}

function ZoomIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.35-4.35" />
    </svg>
  );
}

function formatCreatedAt(value) {
  if (!value) {
    return "";
  }

  const formatted = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(value));

  return formatted.replace(".", "");
}

function IconButton({ className = "", label, title, onClick, children, disabled=false }) {
  const classes = ["icon-button", className].filter(Boolean).join(" ");

  return (
    <button
      type="button"
      className={classes}
      onClick={onClick}
      disabled={disabled}
      title={title || label}
      aria-label={label}
    >
      {children}
    </button>
  );
}

function PhotoCard({
  photo,
  info,
  uploadMessage = "",
  onOpen,
  onOpenDocument,
  onRequestDelete,
  onSelectCategory,
  onSelectTag,
  improvementRequest,
  pageCount = 1,
}) {
  const statusMeta = getPhotoStatusMeta(info?.status);
  const improvementStatusMeta = getImprovementRequestStatusMeta(improvementRequest?.status);
  const createdAtLabel = formatCreatedAt(info?.createdAt);
  const readableText = info?.cleanText || info?.text || "";
  const isPendingUpload = Boolean(photo.isPendingUpload);
  const coverPage = photo.uploadView?.rows.find(page => page.filename === photo.coverName);
  const coverProcessing = coverPage?.status === "processing" || (!photo.uploadView && info?.status === "processing");
  const previewPhase = isPendingUpload ? (photo.uploadPhase ?? "uploading")
    : coverProcessing ? "processing" : coverPage?.uploadPhase;
  const showPreviewZoom = !isPendingUpload && !photo.uploadView?.active && !photo.uploadView?.processing;
  const hasReadableText = Boolean(readableText.trim());
  const canOpenDocument = !isPendingUpload && Boolean(info) && (hasReadableText || Boolean(photo.documentId));
  const busyReason = photo.uploadView?.reason || "";
  const waitingForCredits = photo.waitingForCredits && !busyReason;
  const displayPageCount=Math.max(pageCount,photo.uploadView?.expected||0);
  const incompleteUpload=Boolean(photo.uploadView?.notUploaded||photo.uploadView?.rows.some(p=>p.placeholder));
  const canDeleteFromContent = !isPendingUpload && !busyReason && (info?.status === "no_text" || info?.status === "error");

  function handleCardClick() {
    if (canOpenDocument) {
      onOpenDocument(photo, info);
    }
  }

  return (
    <article
      data-upload-name={isPendingUpload?photo.name:undefined}
      className={`gallery__item ${isPendingUpload ? "gallery__item--uploading" : ""} ${canOpenDocument ? "gallery__item--clickable" : ""}`}
      onClick={handleCardClick}
    >
      {!isPendingUpload && (
        <span className="gallery__delete-hint" title={busyReason||undefined}><IconButton
          className="gallery__delete-button"
          label="Удалить фото"
          title={busyReason||"Удалить фото"}
          disabled={Boolean(busyReason)}
          onClick={(event) => {
            event.stopPropagation();
            onRequestDelete(photo.name);
          }}
        >
          <CloseIcon />
        </IconButton></span>
      )}

      <div className="gallery__meta">
        {createdAtLabel && (
          <p className="gallery__date" title={`Загружено: ${createdAtLabel}`}>
            {createdAtLabel}
          </p>
        )}
        {isPendingUpload ? (
          <p className="gallery__status-badge gallery__status-badge--processing">
            Загружается
          </p>
        ) : photo.uploadView?.active ? <p className="gallery__status-badge gallery__status-badge--processing">Загружается</p> : incompleteUpload ? <p className="gallery__status-badge gallery__status-badge--error">Загружено не полностью</p> : waitingForCredits ? <p className="gallery__status-badge gallery__status-badge--warning">{info?.status==="uploaded"?NO_PROCESSING_CREDITS_STATUS:"Часть фото ждёт обработки"}</p> : statusMeta && (
          <p className={`gallery__status-badge ${statusMeta.badgeClassName}`}>
            {statusMeta.label}
          </p>
        )}
        {!isPendingUpload && improvementStatusMeta?.cardLabel && (
          <p className={`gallery__improvement-badge gallery__improvement-badge--${improvementStatusMeta.tone}`}>
            {improvementStatusMeta.tone === "pending" && <HourglassIcon />}
            {improvementStatusMeta.cardLabel}
          </p>
        )}
      </div>

      <div className="gallery__body">
        <div className="gallery__content">
          {photo.uploadView&&<DocumentUploadProgress view={photo.uploadView} compact/>}
          {!isPendingUpload && ["uploaded", "processing"].includes(info?.status) && <>
            <h4>{info.title || (info.status === "processing" ? "Название загружается…" : "Фото сохранено")}</h4>
            {!waitingForCredits && <p>{info.status === "processing" ? "Обрабатываем фото…" : "Обработка ещё не запущена."}</p>}
          </>}
          {isPendingUpload && (
            <>
              <h4>Загружается новая запись…</h4>
              <p>{uploadMessage || "Загружаем запись..."}</p>
            </>
          )}

          {info?.status === "processed" && (
            <>
              <h4>{info.displayTitle || info.title || "Запись"}</h4>

              <div className="gallery__summary-row">
                <p>{info.summary}</p>
              </div>

              {info.category && (
                <div className="gallery__ai-meta">
                  <button
                    className="gallery__ai-meta-button"
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectCategory?.(info.category);
                    }}
                  >
                    {info.category}
                  </button>
                </div>
              )}

              {info.notes && <p className="gallery__ai-note">{info.notes}</p>}

              <div className="gallery__tags">
                {info.tags.map((tag) => (
                  <button
                    className="gallery__tag-button"
                    type="button"
                    key={tag}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectTag?.(tag);
                    }}
                  >
                    #{tag}
                  </button>
                ))}
              </div>

            </>
          )}

          {!isPendingUpload && info?.status === "recognized" && (
            <>
              <h4>{info.displayTitle || info.title || "Запись"}</h4>
              <p>{getAiUnavailableMessage(info.error)}</p>
            </>
          )}

          {!isPendingUpload && info?.status === "no_text" && (
            <>
              <p>
                Текст не найден.
                <br />
                Можно удалить и загрузить другую запись.
              </p>
            </>
          )}

          {!isPendingUpload && info?.status === "error" && (
            <>
              <p>
                Ошибка обработки.
                <br />
                Можно удалить и загрузить другую запись.
              </p>
              {info.error && <p>{info.error}</p>}
            </>
          )}

          {waitingForCredits && <p>{NO_PROCESSING_CREDITS_MESSAGE}</p>}

          {(canOpenDocument || canDeleteFromContent || waitingForCredits) && (
            <div className="gallery__text-section">
              <div className="gallery__text-actions">
                {canOpenDocument && (
                  <button
                    className="gallery__open-document"
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenDocument(photo, info);
                    }}
                  >
                    {hasReadableText?"Открыть текст":"Открыть документ"}
                  </button>
                )}
                {canOpenDocument && displayPageCount > 1 && (
                  <span className="gallery__page-count">
                    {displayPageCount} {displayPageCount % 100 >= 11 && displayPageCount % 100 <= 14 ? "страниц" : displayPageCount % 10 === 1 ? "страница" : [2, 3, 4].includes(displayPageCount % 10) ? "страницы" : "страниц"}
                  </span>
                )}
                {canDeleteFromContent && (
                  <button
                    className="gallery__open-document"
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onRequestDelete(photo.name);
                    }}
                  >
                    Удалить
                  </button>
                )}
                {waitingForCredits && <Link className="processing-package-button" to="/packages" onClick={event=>event.stopPropagation()}>Пополнить пакет</Link>}
              </div>
            </div>
          )}
        </div>

        <div className="gallery__preview">
          <img
            src={photo.url}
            className="gallery__image"
            alt=""
          />
          <UploadPreviewActivity phase={previewPhase} hasPhoto={Boolean(photo.url)} />
          {showPreviewZoom && (
            <button
              type="button"
              className="gallery__preview-overlay"
              aria-label="Увеличить фото"
              onClick={(event) => {
                event.stopPropagation();
                event.currentTarget.focus({ preventScroll: true });
                onOpen(photo.name);
              }}
            >
              <span className="gallery__preview-zoom" aria-hidden="true">
                <ZoomIcon />
              </span>
            </button>
          )}
        </div>
      </div>

    </article>
  );
}

function arePhotoCardPropsEqual(prev, next) {
  return (
    prev.photo?.name === next.photo?.name &&
    prev.photo?.url === next.photo?.url &&
    prev.photo?.isPendingUpload === next.photo?.isPendingUpload &&
    prev.photo?.uploadPhase === next.photo?.uploadPhase &&
    prev.photo?.uploadView === next.photo?.uploadView &&
    prev.photo?.waitingForCredits === next.photo?.waitingForCredits &&
    prev.pageCount === next.pageCount &&
    prev.info === next.info &&
    prev.uploadMessage === next.uploadMessage &&
    prev.onOpen === next.onOpen &&
    prev.onOpenDocument === next.onOpenDocument &&
    prev.onRequestDelete === next.onRequestDelete &&
    prev.onSelectCategory === next.onSelectCategory &&
    prev.onSelectTag === next.onSelectTag &&
    prev.improvementRequest === next.improvementRequest
  );
}

export default memo(PhotoCard, arePhotoCardPropsEqual);
