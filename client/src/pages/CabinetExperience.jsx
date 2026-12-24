import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import ArchiveMergeDialog from "../components/ArchiveMergeDialog";
import ArchiveMergeWarningDialog from "../components/ArchiveMergeWarningDialog";
import ArchiveLoadingStatus from "../components/ArchiveLoadingStatus";
import CabinetHome from "../components/CabinetHome";
import DocumentPageLoading from "../components/DocumentPageLoading";
import DocumentUploadDialog from "../components/DocumentUploadDialog";
import ImprovementRequestModal from "../components/ImprovementRequestModal";
import { useCabinetFilters } from "../hooks/useCabinetFilters";
import { useCopyFeedback } from "../hooks/useCopyFeedback";
import { useDocuments, archiveDocumentPhotos } from "../hooks/useDocuments";
import { useDocumentUpload } from "../hooks/useDocumentUpload";
import { useImprovementRequest } from "../hooks/useImprovementRequest";
import { useImprovementRequests } from "../hooks/useImprovementRequests";
import { usePhotos } from "../hooks/usePhotos";
import { processPhoto, setPhotoCorrectionApplied } from "../services/api";
import { createDocumentReader } from "../services/documentsApi";
import { clearPendingGuestResult, getPendingGuestResult } from "../utils/guestResultHandoff";
import { clearPendingImprovementDocument, getPendingImprovementDocument } from "../utils/improvementRequestHandoff";
import { getPendingTableRestore, hasTableIntent } from "../utils/tableFlow";
import { uploadPageLabel } from "../utils/documentUploadProgress";
import cabinetStyles from "./CabinetScreen.css?inline";

const DocumentPage = lazy(() => import("../components/DocumentPage"));
const MultipageDocument = lazy(() => import("../components/MultipageDocument"));

export default function CabinetExperience({
  user,
  reloadUser,
  batchUploadContext,
  onClearBatchUpload,
  onOpenImage,
  onSessionExpired,
  requestLegalAgreement
}) {
  const { search } = useLocation();
  const { documentName } = useParams();
  const navigate = useNavigate();
  const tableIntent = hasTableIntent(search);
  const pendingTableRestore = getPendingTableRestore();
  const [improvementModalOpen, setImprovementModalOpen] = useState(false);
  const { photos, reloadPhotos: reloadRawPhotos } = usePhotos(true, {
    ownerKey: user.id,
    onPhotosChanged: reloadUser
  });
  const { documents, error: documentsError, reloadDocuments, removeDocuments } = useDocuments(user.id, onSessionExpired);
  const documentReader = useMemo(createDocumentReader, []);
  const documentVersion = documentName?.startsWith("d-")
    ? documents?.find((item) => item.id === documentName.slice(2))?.structureVersion
    : undefined;
  useEffect(() => {
    if (!documentName) documentReader.discardOpeningRequest();
  }, [documentName, documentReader]);
  const reloadPhotos = useCallback(async (options) => {
    await reloadRawPhotos(options);
    await reloadDocuments();
  }, [reloadRawPhotos, reloadDocuments]);
  const [mergeSelection, setMergeSelection] = useState(null);
  const [archiveError, setArchiveError] = useState("");
  const [retryingDocument, setRetryingDocument] = useState(false);
  const [retryProcessingError, setRetryProcessingError] = useState("");
  const [updatingCorrectionId, setUpdatingCorrectionId] = useState("");
  const [correctionError, setCorrectionError] = useState("");
  const [showPostAuthNextStep, setShowPostAuthNextStep] = useState(false);
  const { copiedMap: documentCopiedMap, copyText: handleDocumentCopy, resetCopied } = useCopyFeedback();
  const fileInputRef = useRef(null);
  const documentUpload = useDocumentUpload({
    user, reloadPhotos, reloadUser, batchContext: batchUploadContext,
    onUploadStarted: () => navigate("/documents/upload"),
    onDocumentCreated: (id) => navigate(`/documents/d-${id}`),
    onPageReady: (id, pageId, { first }) => navigate(`/documents/d-${id}?page=${pageId}`, {
      replace: !first || Boolean(documentName)
    })
  });
  const {
    uploading: cabinetUploading,
    uploadMessage: cabinetUploadMessage,
    pendingPhotos,
    handleUpload
  } = documentUpload;
  const uploadPhases = new Map(documentUpload.session?.items.map(item => [item.name, item.phase]));
  const archivePendingPhotos = documentUpload.session?.mode !== "separate" && documentUpload.session?.documentId
    ? []
    : pendingPhotos.map(photo => {
      const uploadPhase = uploadPhases.get(photo.name);
      const uploadMessage = ["preparing", "queued", "failed", "interrupted"].includes(uploadPhase)
        ? uploadPageLabel({ uploadPhase }) : photo.uploadMessage;
      return { ...photo, uploadPhase, uploadMessage };
    });
  const archivePhotos = useMemo(() => archiveDocumentPhotos(documents, photos, documentUpload.session, user),
    [documents, photos, documentUpload.session, user]);
  const photosCount = archivePhotos.length;
  const pendingUploadName = documentUpload.activeUpload?.pendingName;
  useEffect(() => {
    if (documentName || !pendingUploadName) return;
    document.querySelector(`[data-upload-name="${pendingUploadName}"]`)?.scrollIntoView({ block: "start" });
  }, [documentName, pendingUploadName]);
  const activeDocumentPhoto = documentName
    ? photos.find((photo) => photo.name === documentName)
    : null;
  const activeDocumentInfo = activeDocumentPhoto || null;
  const {
    requestsByDocumentId: improvementRequestsByDocumentId,
    upsertRequest: upsertImprovementRequest
  } = useImprovementRequests(true);
  const {
    request: improvementRequest,
    loading: improvementRequestLoading,
    submitting: improvementRequestSubmitting,
    error: improvementRequestError,
    submitRequest: submitImprovementRequest
  } = useImprovementRequest(documentName, Boolean(documentName && documentName !== "upload" && !documentName.startsWith("d-")), {
    onRequestChanged: upsertImprovementRequest
  });

  useEffect(() => {
    setCorrectionError("");
    setUpdatingCorrectionId("");
  }, [documentName]);
  const {
    searchQuery,
    setSearchQuery,
    browseMode,
    activeCategory,
    activeSection,
    activeTopic,
    activeTag,
    activeYear,
    activeMonth,
    activeDay,
    showTags,
    sectionOptions,
    topicOptions,
    tagOptions,
    yearOptions,
    monthOptions,
    dayOptions,
    filteredPhotos,
    selectionPhotos,
    selectionScopeKey,
    isFiltered,
    hiddenPhotosCount,
    nextPhotosCount,
    showMorePhotos,
    selectBrowseMode,
    resetCategory,
    selectCategory: applyCategoryFilter,
    resetTopicFilters,
    selectSection,
    selectTopic,
    resetTag,
    selectTag: applyTagFilter,
    resetDateFilters,
    selectYear,
    selectMonth,
    selectDay,
    toggleTags
  } = useCabinetFilters(archivePhotos);

  async function removeArchiveDocuments(names,onProgress){
    const result=await removeDocuments(names,onProgress);
    await Promise.allSettled([reloadRawPhotos(),reloadUser()]);return result;
  }
  function requestMerge(names,onSuccess){
    setArchiveError("");
    const sources=archivePhotos.filter(p=>names.includes(p.name));
    if(sources.some(p=>p.pageCount!==1)){setArchiveError("Пока можно объединять только одностраничные документы. Уберите многостраничные из выбора.");return;}
    if(sources.some(p=>!p.availableActions.merge)){setArchiveError("Дождитесь завершения загрузки, обработки или проверки заявки.");return;}
    sources.sort((a,b)=>new Date(a.createdAt)-new Date(b.createdAt)||(BigInt(a.coverPageId)<BigInt(b.coverPageId)?-1:1));
    setMergeSelection({sources,onSuccess});
  }

  function handleBatchAwareUpload(event) {
    const upload = handleUpload(event);
    if (event.target.files?.length) onClearBatchUpload();
    return upload;
  }

  useEffect(() => {
    if (!user) {
      return;
    }

    const pendingDocumentId = getPendingImprovementDocument();
    if (!pendingDocumentId) {
      return;
    }

    if (documentName === pendingDocumentId) {
      clearPendingImprovementDocument();
      const timeoutId = window.setTimeout(() => setImprovementModalOpen(true), 0);
      return () => window.clearTimeout(timeoutId);
    }

    if (photos.some((photo) => photo.name === pendingDocumentId)) {
      navigate(`/documents/${encodeURIComponent(pendingDocumentId)}`);
    }
  }, [documentName, navigate, photos, user]);

  useEffect(() => {
    if (!user) {
      return;
    }

    const pendingGuestResult = getPendingGuestResult();
    if (!pendingGuestResult) {
      return;
    }

    if (photos.some((photo) => photo.name === pendingGuestResult)) {
      const restoreTables = pendingTableRestore === pendingGuestResult;
      setShowPostAuthNextStep(!restoreTables);
      clearPendingGuestResult();
      if (documentName !== pendingGuestResult || restoreTables) {
        navigate(`/documents/${encodeURIComponent(pendingGuestResult)}${restoreTables ? "?view=tables" : ""}`);
      }
    }
  }, [documentName, navigate, pendingTableRestore, photos, user]);

  const requestCabinetUpload = useCallback(() => {
    requestLegalAgreement(() => fileInputRef.current?.click());
  }, [requestLegalAgreement]);

  const openDocument = useCallback(function openDocument(photo) {
    resetCopied();
    documentReader.prepare(photo.name);
    navigate(`/documents/${encodeURIComponent(photo.name)}${tableIntent ? "?view=tables" : ""}`);
  }, [documentReader, navigate, resetCopied, tableIntent]);

  const closeDocument = useCallback(function closeDocument() {
    resetCopied();
    navigate("/");
  }, [navigate, resetCopied]);

  const handlePostAuthProcessAnother = useCallback(() => {
    setShowPostAuthNextStep(false);
    closeDocument();
  }, [closeDocument]);

  const selectCategory = useCallback(function selectCategory(category) {
    applyCategoryFilter(category);
    resetCopied();
    navigate("/");
  }, [applyCategoryFilter, navigate, resetCopied]);

  const selectTag = useCallback(function selectTag(tag) {
    applyTagFilter(tag);
    resetCopied();
    navigate("/");
  }, [applyTagFilter, navigate, resetCopied]);

  async function handleImprovementRequestSubmit({ comment }) {
    try {
      const created = await submitImprovementRequest({ comment });
      if (created) {
        setImprovementModalOpen(false);
      }
    } catch {
      // The hook keeps the modal open and exposes a user-facing error.
    }
  }

  async function handleCabinetProcessingRetry() {
    if (!activeDocumentPhoto?.name || retryingDocument) return;
    setRetryingDocument(true);
    setRetryProcessingError("");
    try {
      await processPhoto(activeDocumentPhoto.name);
      await Promise.all([reloadPhotos(), reloadUser()]);
    } catch (error) {
      setRetryProcessingError(error.message || "Не удалось повторить обработку. Попробуйте позже.");
    } finally {
      setRetryingDocument(false);
    }
  }

  async function handleCabinetCorrectionToggle(correction) {
    if (!activeDocumentPhoto?.name || updatingCorrectionId) return;
    setUpdatingCorrectionId(correction.id);
    setCorrectionError("");

    try {
      await setPhotoCorrectionApplied(
        activeDocumentPhoto.name,
        correction.id,
        !correction.applied
      );
      await reloadPhotos();
    } catch (error) {
      setCorrectionError(error.message || "Не удалось изменить замену. Попробуйте позже.");
    } finally {
      setUpdatingCorrectionId("");
    }
  }

  return (
    <>
      <style href="word2you-cabinet" precedence="screen">{cabinetStyles}</style>
      {(documentsError||documentUpload.error)&&<p className="document-improvement__error" role="alert">{documentsError||documentUpload.error}</p>}
      {documentName ? (
        <Suspense fallback={<DocumentPageLoading onBack={closeDocument} />}>
          <MultipageDocument
            key={documentName}
            name={documentName}
            user={user}
            documentReader={documentReader}
            documentVersion={documentVersion}
            onSessionExpired={onSessionExpired}
            onBack={closeDocument}
            onOpenImage={onOpenImage}
            reloadPhotos={reloadPhotos}
            reloadUser={reloadUser}
            upload={documentUpload}
            initialTextTab={tableIntent ? "tables" : undefined}
            autoRestoreTables={pendingTableRestore === documentName}
            fallback={<DocumentPage
              photo={activeDocumentPhoto}
              info={activeDocumentInfo}
              copiedMap={documentCopiedMap}
              onBack={closeDocument}
              onOpenImage={onOpenImage}
              onCopy={handleDocumentCopy}
              onSelectCategory={selectCategory}
              onSelectTag={selectTag}
              improvementRequest={improvementRequest}
              improvementRequestLoading={improvementRequestLoading}
              improvementRequestError={improvementRequestError}
              onRequestImprovement={() => setImprovementModalOpen(true)}
              onRetryProcessing={handleCabinetProcessingRetry}
              retryProcessing={retryingDocument}
              retryProcessingError={retryProcessingError}
              onToggleCorrection={handleCabinetCorrectionToggle}
              updatingCorrectionId={updatingCorrectionId}
              correctionError={correctionError}
              isAuthenticated
              packageRemaining={Number(user.packageRemaining || 0)}
              giftRemaining={Number(user.giftRemaining || 0)}
              tableTrialAvailable={Boolean(user.tableTrialAvailable)}
              tableTrialRemaining={user.tableTrialRemaining}
              onTableReady={() => Promise.all([reloadPhotos(), reloadUser()])}
              initialTextTab={tableIntent ? "tables" : undefined}
              autoTablePending={documentUpload.autoTables.pending.has(documentName)}
              autoRestoreTables={pendingTableRestore === documentName}
              showPostAuthNextStep={showPostAuthNextStep}
              postAuthUserId={user.id}
              postAuthProcessingOrdinal={Number(user.recordsProcessedTotal || user.recordsUsed || 0) + 1}
              onProcessAnother={handlePostAuthProcessAnother}
            />}
          />
        </Suspense>
      ) : (
        documents === null ? (
          documentsError
            ? <p className="document-page__empty">{documentsError}</p>
            : <ArchiveLoadingStatus />
        ) :
        <CabinetHome
          key={user.id}
          batchUploadIntent={Boolean(batchUploadContext)}
          user={user}
          recordsUsed={photosCount}
          photosCount={photosCount}
          pendingPhotos={archivePendingPhotos}
          filteredPhotos={filteredPhotos}
          selectionPhotos={selectionPhotos}
          selectionScopeKey={selectionScopeKey}
          isFiltered={isFiltered}
          improvementRequestsByDocumentId={improvementRequestsByDocumentId}
          uploadMessage={cabinetUploadMessage}
          uploadPhase={documentUpload.activeUpload?.phase}
          uploading={cabinetUploading}
          reloadUser={reloadUser}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          browseMode={browseMode}
          activeCategory={activeCategory}
          activeSection={activeSection}
          activeTopic={activeTopic}
          activeTag={activeTag}
          activeYear={activeYear}
          activeMonth={activeMonth}
          activeDay={activeDay}
          showTags={showTags}
          sectionOptions={sectionOptions}
          topicOptions={topicOptions}
          tagOptions={tagOptions}
          yearOptions={yearOptions}
          monthOptions={monthOptions}
          dayOptions={dayOptions}
          hiddenPhotosCount={hiddenPhotosCount}
          nextPhotosCount={nextPhotosCount}
          selectBrowseMode={selectBrowseMode}
          resetCategory={resetCategory}
          resetTopicFilters={resetTopicFilters}
          selectSection={selectSection}
          selectTopic={selectTopic}
          resetTag={resetTag}
          applyTagFilter={applyTagFilter}
          resetDateFilters={resetDateFilters}
          selectYear={selectYear}
          selectMonth={selectMonth}
          selectDay={selectDay}
          toggleTags={toggleTags}
          showMorePhotos={showMorePhotos}
          fileInputRef={fileInputRef}
          onRequestUpload={requestCabinetUpload}
          handleUpload={handleBatchAwareUpload}
          onCancelUpload={onClearBatchUpload}
          onOpenImage={name=>onOpenImage(archivePhotos.find(p=>p.name===name)?.coverName||name)}
          onOpenDocument={openDocument}
          onDelete={name=>removeArchiveDocuments([name])}
          onDeleteMany={removeArchiveDocuments}
          onMerge={requestMerge}
          onSelectCategory={selectCategory}
          onSelectTag={selectTag}
        />
      )}

      <DocumentUploadDialog upload={documentUpload} />
      <ArchiveMergeWarningDialog message={archiveError} onClose={() => setArchiveError("")} />
      {mergeSelection && <ArchiveMergeDialog selection={mergeSelection} onClose={() => setMergeSelection(null)}
        onMerged={async () => {
          mergeSelection.onSuccess?.();
          setMergeSelection(null);
          await Promise.all([reloadPhotos(), reloadUser()]);
        }} />}
      {improvementModalOpen && (
        <ImprovementRequestModal
          submitting={improvementRequestSubmitting}
          error={improvementRequestError}
          onSubmit={handleImprovementRequestSubmit}
          onClose={() => setImprovementModalOpen(false)}
        />
      )}
    </>
  );
}
