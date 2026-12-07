import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import DocumentPageLoading from "./DocumentPageLoading";
import GuestHome from "./GuestHome";
import { PHOTO_FILE_ACCEPT } from "../constants/photoUpload";
import { useCopyFeedback } from "../hooks/useCopyFeedback";
import { useGuestDocumentPageData } from "../hooks/useGuestDocumentPageData";
import { useGuestUpload } from "../hooks/useGuestUpload";
import { hasTableIntent } from "../utils/tableFlow";
import { batchUploadPath, hasBatchTrial } from "../utils/batchFlow";

const DocumentPage = lazy(() => import("./DocumentPage"));

function GuestExperience({
  documents,
  access,
  loading,
  addDocument,
  retryDocument,
  setCorrectionApplied,
  authProviders,
  onProviderLogin,
  onOpenImage,
  onRequestImprovement
}) {
  const navigate = useNavigate();
  const search = useLocation().search;
  const tableIntent = hasTableIntent(search);
  const batchTrial = hasBatchTrial(search);
  const { guestDocumentId } = useParams();
  const activeDocumentId = guestDocumentId || null;
  const [scrollTargetDocumentId, setScrollTargetDocumentId] = useState(null);
  const [retryingDocument, setRetryingDocument] = useState(false);
  const [retryProcessingError, setRetryProcessingError] = useState("");
  const [updatingCorrectionId, setUpdatingCorrectionId] = useState("");
  const [correctionError, setCorrectionError] = useState("");
  const fileInputRef = useRef(null);
  const { copiedMap, copyText, resetCopied } = useCopyFeedback();
  const activeDocument = useMemo(
    () => documents.find((document) => String(document.id) === String(activeDocumentId)) || null,
    [activeDocumentId, documents]
  );
  const { photo, info } = useGuestDocumentPageData(activeDocument);
  const uploadAllowed = access?.uploadAllowed !== false;
  const limitMessage = "Гостевая загрузка без входа уже использована. Чтобы загрузить новую запись, войдите в кабинет.";

  const handleUploadStart = useCallback(() => {
    setScrollTargetDocumentId(null);
  }, []);

  const handleUploadSuccess = useCallback((document) => {
    if (document?.id) {
      if (tableIntent && ["processed", "recognized"].includes(document.status)) {
        navigate(`/guest-documents/${encodeURIComponent(document.id)}?view=tables`);
        return;
      }
      setScrollTargetDocumentId(document.id);
    }
  }, [navigate, tableIntent]);

  const handleScrollTargetHandled = useCallback(() => {
    setScrollTargetDocumentId(null);
  }, []);

  const {
    uploading,
    uploadMessage,
    uploadPreviewFile,
    error,
    replacingDocumentId,
    openUpload,
    handleUpload
  } = useGuestUpload({
    uploadAllowed,
    limitMessage,
    addGuestDocument: addDocument,
    onUploadStart: handleUploadStart,
    onUploadSuccess: handleUploadSuccess,
    fileInputRef
  });

  useEffect(() => {
    setRetryProcessingError("");
    setCorrectionError("");
    setUpdatingCorrectionId("");
    resetCopied();
  }, [activeDocumentId, resetCopied]);

  function openDocument(document) {
    navigate(`/guest-documents/${encodeURIComponent(document.id)}${tableIntent ? "?view=tables" : batchTrial ? "?intent=batch-trial" : ""}`);
  }

  function closeDocument() {
    navigate(-1);
  }

  function requestDocumentLogin(providerId, options = {}) {
    const guestResultId = activeDocument?.filename || activeDocument?.id || "";
    onProviderLogin(providerId, {
      placement: "document_after_result", source: "guest_result_cta", ...options,
      guestResultId,
      ...(batchTrial && !options.restoreTables && (!options.source || options.source === "guest_result_cta")
        ? { batchUpload: true, source: "batch_trial", placement: "batch_trial_result" } : {})
    });
  }

  async function handleProcessingRetry() {
    if (!activeDocument?.id || retryingDocument) return;
    setRetryingDocument(true);
    setRetryProcessingError("");
    try {
      await retryDocument(activeDocument.id);
    } catch (retryError) {
      setRetryProcessingError(retryError.message || "Не удалось повторить обработку. Попробуйте позже.");
    } finally {
      setRetryingDocument(false);
    }
  }

  async function handleCorrectionToggle(correction) {
    if (!activeDocument?.id || updatingCorrectionId) return;
    setUpdatingCorrectionId(correction.id);
    setCorrectionError("");

    try {
      await setCorrectionApplied(activeDocument.id, correction.id, !correction.applied);
    } catch (updateError) {
      setCorrectionError(updateError.message || "Не удалось изменить замену. Попробуйте позже.");
    } finally {
      setUpdatingCorrectionId("");
    }
  }

  return (
    <>
      {activeDocument ? (
        <Suspense fallback={<DocumentPageLoading onBack={closeDocument} />}>
          <DocumentPage
            photo={photo}
            info={info}
            copiedMap={copiedMap}
            onBack={closeDocument}
            onOpenImage={onOpenImage}
            onCopy={copyText}
            authProviders={authProviders}
            onProviderLogin={requestDocumentLogin}
            initialTextTab={tableIntent ? "tables" : "text"}
            improvementRequest={activeDocument.improvementRequest || null}
            onRequestImprovement={() => onRequestImprovement(activeDocument)}
            onRetryProcessing={handleProcessingRetry}
            retryProcessing={retryingDocument}
            retryProcessingError={retryProcessingError}
            onToggleCorrection={handleCorrectionToggle}
            updatingCorrectionId={updatingCorrectionId}
            correctionError={correctionError}
          />
        </Suspense>
      ) : (
        <GuestHome
          documents={documents}
          access={access}
          loading={loading}
          uploading={uploading}
          uploadMessage={uploadMessage}
          uploadPreviewFile={uploadPreviewFile}
          error={error}
          replacingDocumentId={replacingDocumentId}
          scrollTargetDocumentId={scrollTargetDocumentId}
          onScrollTargetHandled={handleScrollTargetHandled}
          onUpload={openUpload}
          onOpenImage={onOpenImage}
          onOpenDocument={openDocument}
          onUploadAnother={openUpload}
          onProviderLogin={onProviderLogin}
          authProviders={authProviders}
        />
      )}

      {batchTrial && documents.some((document) => ["processed", "recognized"].includes(document.status)) && (
        <aside className="batch-upload-entry">
          <p>Готовы продолжить с несколькими страницами? После входа выберите несколько файлов одновременно: страницы одного документа или отдельные документы. 1 фото — 1 обработка.</p>
          <Link to={batchUploadPath("batch_trial_result")}>Войти и загрузить несколько фото</Link>
        </aside>
      )}

      <input
        ref={fileInputRef}
        className="upload-input"
        type="file"
        accept={PHOTO_FILE_ACCEPT}
        onChange={handleUpload}
        disabled={uploading || !uploadAllowed}
      />
    </>
  );
}

export default GuestExperience;
