import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import AppHeader from "../components/AppHeader";
import ArchiveLoadingStatus from "../components/ArchiveLoadingStatus";
import BatchUploadEntry from "../components/BatchUploadEntry";
import GuestExperience from "../components/GuestExperience";
import ImprovementRequestModal from "../components/ImprovementRequestModal";
import LegalAgreementModal from "../components/LegalAgreementModal";
import Modal from "../components/Modal";
import PageFooter from "../components/PageFooter";
import PublicHomePreview from "../components/PublicHomePreview";
import { useAuthContext } from "../contexts/AuthContext";
import { useGuestDocument } from "../hooks/useGuestDocument";
import { useLegalAgreement } from "../hooks/useLegalAgreement";
import { trackGoal } from "../services/analytics";
import { getPhotoUrl } from "../services/api";
import { clearPendingGuestResult, rememberPendingGuestResult } from "../utils/guestResultHandoff";
import { rememberPendingImprovementDocument } from "../utils/improvementRequestHandoff";
import { clearPendingTableRestore, hasTableIntent, rememberPendingTableRestore } from "../utils/tableFlow";
import { BATCH_TRIAL_PATH, clearPendingBatchUpload, consumePendingBatchUpload, getBatchRouteContext, getPendingBatchUpload } from "../utils/batchFlow";

const CabinetExperience = lazy(() => import("./CabinetExperience"));

function App() {
  const { pathname, search } = useLocation();
  const tableIntent = hasTableIntent(search);
  const navigate = useNavigate();
  const { documentName } = useParams();
  const { user, authProviders, authLoading, loginWithProvider, logout, reloadUser, batchAuthError, dismissBatchAuthError, emailAuthOpen } = useAuthContext();
  const batchRouteContext = getBatchRouteContext(search);
  const [batchUploadContext, setBatchUploadContext] = useState(null);
  const {
    legalAgreementOpen,
    requestLegalAgreement,
    acceptLegalAgreement,
    closeLegalAgreement,
    legalAgreementAccepting
  } = useLegalAgreement({ user, reloadUser });
  const {
    guestDocuments,
    guestAccess,
    guestLoading,
    addGuestDocument,
    retryGuestDocument,
    setGuestCorrectionApplied
  } = useGuestDocument(!user);
  const [activePhoto, setActivePhoto] = useState(null);
  const [guestImprovementDocumentId, setGuestImprovementDocumentId] = useState("");
  const recordLimit = Number(user?.recordLimit || 0);
  const recordsUsed = Number(user?.recordsUsed ?? 0);

  const requestProviderLogin = useCallback((providerId, options = {}) => {
    if (!user && guestDocuments.length > 0) {
      trackGoal("auth_click_after_upload", {
        provider: providerId,
        ...(options.placement ? { placement: options.placement } : {})
      });
    }

    requestLegalAgreement(() => {
      clearPendingTableRestore();
      clearPendingGuestResult();
      if (options.guestResultId && !options.batchUpload) {
        rememberPendingGuestResult(options.guestResultId);
        if (options.restoreTables) rememberPendingTableRestore(options.guestResultId);
      }
      if (options.improvementDocumentId) {
        rememberPendingImprovementDocument(options.improvementDocumentId);
      }
      loginWithProvider(providerId, {
        source: options.source || (options.placement ? "guest_result" : "app_login"),
        placement: options.placement || "app",
        batchUpload: Boolean(options.batchUpload)
      });
    });
  }, [guestDocuments.length, loginWithProvider, requestLegalAgreement, user]);

  useEffect(() => {
    if (authLoading) return;
    const context = (pathname === "/" ? getBatchRouteContext(search) : null) || getPendingBatchUpload();
    if (!user || !context) {
      if (pathname !== "/" || tableIntent) {
        if (!emailAuthOpen) clearPendingBatchUpload();
        // Clear the in-memory intent together with its sessionStorage entry.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setBatchUploadContext(null);
      }
      return;
    }
    consumePendingBatchUpload();
    clearPendingGuestResult();
    clearPendingTableRestore();
    setBatchUploadContext(context);
    const params = new URLSearchParams(search);
    if (params.get("intent") === "batch" || pathname !== "/") {
      params.delete("intent");
      params.delete("placement");
      navigate({ pathname: "/", search: params.toString() ? `?${params}` : "" }, { replace: true });
    }
  }, [authLoading, emailAuthOpen, navigate, pathname, search, tableIntent, user]);

  function cancelBatchUpload() {
    clearPendingBatchUpload();
    dismissBatchAuthError();
    setBatchUploadContext(null);
    navigate(user ? "/" : BATCH_TRIAL_PATH, { replace: true });
  }

  function requestBatchLogin(providerId) {
    const context = batchRouteContext || batchAuthError || { source: "batch_promo", placement: "batch_entry" };
    requestProviderLogin(providerId, { ...context, batchUpload: true });
  }

  function openGuestImprovementRequest(document) {
    if (!document?.filename) {
      return;
    }
    setGuestImprovementDocumentId(document.filename);
  }

  function loginForImprovement(providerId, options = {}) {
    setGuestImprovementDocumentId("");
    requestProviderLogin(providerId, {
      ...options,
      source: "guest_improvement",
      improvementDocumentId: guestImprovementDocumentId
    });
  }

  if (authLoading) {
    if (pathname === "/") return <PublicHomePreview />;
    return <div className="page page--centered">Загрузка...</div>;
  }

  return (
    <div className="page">
      <AppHeader
        user={user}
        recordsUsed={recordsUsed}
        recordLimit={recordLimit}
        authProviders={authProviders}
        onProviderLogin={requestProviderLogin}
        onLogout={logout}
        logoLinkEnabled={Boolean(documentName)}
      />

      {!user && pathname === "/" && (batchRouteContext || batchAuthError) ? (
        <BatchUploadEntry
          providers={authProviders}
          onProviderLogin={requestBatchLogin}
          onCancel={cancelBatchUpload}
          authError={Boolean(batchAuthError)}
        />
      ) : !user && (
        <GuestExperience
          documents={guestDocuments}
          access={guestAccess}
          loading={guestLoading}
          addDocument={addGuestDocument}
          retryDocument={retryGuestDocument}
          setCorrectionApplied={setGuestCorrectionApplied}
          authProviders={authProviders}
          onProviderLogin={requestProviderLogin}
          onOpenImage={setActivePhoto}
          onRequestImprovement={openGuestImprovementRequest}
        />
      )}

      {user && (
        <Suspense fallback={<ArchiveLoadingStatus />}>
          <CabinetExperience
            key={user.id}
            user={user}
            reloadUser={reloadUser}
            batchUploadContext={batchUploadContext}
            onClearBatchUpload={() => setBatchUploadContext(null)}
            onOpenImage={setActivePhoto}
            requestLegalAgreement={requestLegalAgreement}
          />
        </Suspense>
      )}

      {activePhoto && (
        <Modal
          key={activePhoto}
          src={activePhoto.startsWith("http") ? activePhoto : getPhotoUrl(activePhoto)}
          onClose={() => setActivePhoto(null)}
        />
      )}

      {legalAgreementOpen && (
        <LegalAgreementModal
          accepting={legalAgreementAccepting}
          onAccept={acceptLegalAgreement}
          onClose={closeLegalAgreement}
        />
      )}

      {!user && guestImprovementDocumentId && (
        <ImprovementRequestModal
          requiresAuth
          authProviders={authProviders}
          onProviderLogin={loginForImprovement}
          onClose={() => setGuestImprovementDocumentId("")}
        />
      )}

      <PageFooter />
    </div>
  );
}

export default App;
