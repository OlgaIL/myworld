import { useEffect, useRef, useState } from "react";
import { PHOTO_FORMATS_LABEL } from "../constants/photoUpload";
import UploadActionIcon from "./UploadActionIcon";
import UploadPreviewActivity from "./UploadPreviewActivity";

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function UploadZoneProgress({ statusMessage, previewFile }) {
  const imageRef = useRef(null);
  const [previewReady, setPreviewReady] = useState(false);

  useEffect(() => {
    if (!previewFile || !imageRef.current || typeof URL.createObjectURL !== "function") return;
    const url = URL.createObjectURL(previewFile);
    imageRef.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [previewFile]);

  return (
    <div className="upload-zone upload-zone--busy">
      <button className="upload-zone__button primary-upload-action" type="button" disabled>
        {!previewFile && <span className="gallery__upload-spinner upload-status-spinner" aria-hidden="true" />}
        {previewFile ? "Фото отправлено" : statusMessage}
      </button>
      {previewFile && (
        <div className="upload-zone__recognition">
          <div className="upload-zone__preview" hidden={!previewReady}>
            <img
              ref={imageRef}
              alt="Фото для распознавания"
              onLoad={() => setPreviewReady(true)}
              onError={() => setPreviewReady(false)}
            />
            <UploadPreviewActivity phase="processing" />
          </div>
          <p className="upload-zone__status">
            {!previewReady && <span className="gallery__upload-spinner upload-status-spinner" aria-hidden="true" />}
            {statusMessage}
          </p>
        </div>
      )}
      <span className="upload-zone__status-hint">Результат появится сразу после обработки</span>
    </div>
  );
}

function UploadZone({
  title,
  description,
  footnote,
  formatsLabel = PHOTO_FORMATS_LABEL,
  actionLabel,
  statusMessage,
  previewFile,
  uploading = false,
  disabled = false,
  onUpload
}) {
  const progressMessage = statusMessage || "Файлы загружаются…";

  return (
    <>
      {uploading ? (
        <UploadZoneProgress statusMessage={progressMessage} previewFile={previewFile} />
      ) : (
        <button className="upload-zone" type="button" onClick={() => onUpload()} disabled={disabled} aria-label={title}>
          <span className="upload-zone__plus" aria-hidden="true">
            <PlusIcon />
          </span>
          <span className="upload-zone__title">{title}</span>
          {!actionLabel && <span className="upload-zone__action">или выберите файл</span>}
          <span className="upload-zone__description">{description}</span>
          {actionLabel && (
            <span className="upload-zone__button primary-upload-action">
              <UploadActionIcon />
              {actionLabel}
            </span>
          )}
          <span className="upload-zone__formats">{formatsLabel}</span>
          {footnote && <span className="upload-zone__footnote">{footnote}</span>}
        </button>
      )}
      <span className="upload-zone__announcement" role="status">{uploading ? progressMessage : ""}</span>
    </>
  );
}

export default UploadZone;
