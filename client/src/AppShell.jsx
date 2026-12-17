import { lazy, Suspense } from "react";
import { Outlet, Route, Routes, useLocation } from "react-router-dom";
import AnalyticsTracker from "./components/AnalyticsTracker";
import InspectletTracker from "./components/InspectletTracker";
import InspectletRouteBoundary from "./components/InspectletRouteBoundary";
import PresenceTracker from "./components/PresenceTracker";
import CookieNotice from "./components/CookieNotice";
import App from "./pages/App";
import { AuthProvider } from "./contexts/AuthContext";
import PageSeo from "./components/PageSeo";
import PromoNavigationScroll from "./components/PromoNavigationScroll";
import DocumentNavigationScroll from "./components/DocumentNavigationScroll";
import useDialogViewport from "./hooks/useDialogViewport";

const AdminPage = lazy(() => import("./pages/AdminPage"));
const OcrReviewPage = lazy(() => import("./pages/OcrReviewPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const PublicScreenStyles = lazy(() => import("./pages/PublicScreenStyles"));
const AboutPage = lazy(() => import("./pages/AboutPage"));
const ConsentPage = lazy(() => import("./pages/ConsentPage"));
const PackagesPage = lazy(() => import("./pages/PackagesPage"));
const HandwritingToTextLanding = lazy(() => import("./pages/HandwritingToTextLanding"));
const PhotoToTextLanding = lazy(() => import("./pages/PhotoToTextLanding"));
const FeatureLanding = lazy(() => import("./pages/FeatureLanding"));
const SingleImageLanding = lazy(() => import("./pages/SingleImageLanding"));
const Articles = lazy(() => import("./pages/Articles"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const RequisitesPage = lazy(() => import("./pages/RequisitesPage"));
const TermsPage = lazy(() => import("./pages/TermsPage"));
const ArchiveDeletionPreview = import.meta.env.DEV ? lazy(() => import("./pages/ArchiveDeletionPreview")) : null;

function PageLoadingStatus() {
  return (
    <div className="page page--centered" role="status">
      <span className="packages-loading-status page-loading-status">
        <span className="gallery__upload-spinner upload-status-spinner" aria-hidden="true" />
        <span>Загружаем страницу…</span>
      </span>
    </div>
  );
}

export default function AppShell() {
  useDialogViewport();
  const pathname = useLocation().pathname;
  const isOcrReview = pathname === "/admin-control/ocr-check";
  if (import.meta.env.DEV && pathname === "/preview/archive-deletion") {
    return <Suspense fallback={<p>Загрузка примера…</p>}><ArchiveDeletionPreview /></Suspense>;
  }
  return (
    <>
      <PageSeo />
      <DocumentNavigationScroll />
      {!isOcrReview && <><AnalyticsTracker /><InspectletTracker /><PresenceTracker /><CookieNotice /></>}
      <InspectletRouteBoundary><Routes>
        <Route element={<Suspense fallback={<PageLoadingStatus />}><Outlet /></Suspense>}>
          <Route path="/admin-control" element={<AdminPage />} />
          <Route path="/admin-control/ocr-check" element={<OcrReviewPage />} />
        </Route>
        <Route element={
          <Suspense fallback={<PageLoadingStatus />}>
            <PublicScreenStyles />
            <PromoNavigationScroll />
            <Outlet />
          </Suspense>
        }>
          <Route path="/about" element={<AboutPage />} />
          <Route path="/articles" element={<Articles />} />
          <Route path="/articles/copy-text-from-photo-phone" element={<Articles slug="copy-text-from-photo-phone" />} />
          <Route path="/articles/handwriting-to-typed-text" element={<Articles slug="handwriting-to-typed-text" />} />
          <Route path="/articles/scan-to-word" element={<Articles slug="scan-to-word" />} />
          <Route path="/articles/photograph-document" element={<Articles slug="photograph-document" />} />
          <Route path="/handwriting-to-text" element={<HandwritingToTextLanding />} />
          <Route path="/photo-to-text" element={<PhotoToTextLanding />} />
          <Route path="/photo-to-word" element={<SingleImageLanding kind="word" />} />
          <Route path="/screenshot-to-text" element={<SingleImageLanding kind="screenshot" />} />
          <Route path="/batch-photo-to-text" element={<AuthProvider><FeatureLanding kind="batch" /></AuthProvider>} />
          <Route path="/table-from-photo" element={<FeatureLanding kind="tables" />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/packages" element={<AuthProvider><PackagesPage /></AuthProvider>} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/consent" element={<ConsentPage />} />
          <Route path="/requisites" element={<RequisitesPage />} />
        </Route>
        <Route
          path="/account"
          element={
            <AuthProvider>
              <Suspense fallback={<PageLoadingStatus />}>
                <PublicScreenStyles />
                <AccountPage />
              </Suspense>
            </AuthProvider>
          }
        />
        <Route
          path="/"
          element={
            <AuthProvider>
              <App />
            </AuthProvider>
          }
        />
        <Route
          path="/documents/:documentName"
          element={
            <AuthProvider>
              <App />
            </AuthProvider>
          }
        />
        <Route
          path="/guest-documents/:guestDocumentId"
          element={
            <AuthProvider>
              <App />
            </AuthProvider>
          }
        />
      </Routes></InspectletRouteBoundary>
    </>
  );
}
