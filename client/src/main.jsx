import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import AppShell from "./AppShell";
import { PublicLimitsProvider } from "./contexts/PublicLimitsContext";
// Keep page styles available in prerendered HTML and in Inspectlet recordings.
import "./components/DocumentTextVariants.css";
import "./components/DocumentUploadProgress.css";
import "./components/ArchiveBulkActions.css";
import "./components/BatchUploadHint.css";
import "./components/CabinetHome.css";
import "./components/DocumentPageNavigation.css";
import "./components/MultipageDocument.css";
import "./pages/FeatureLanding.css";
import "./components/InspectletConsentLink.css";
import "./components/PromoRelatedLinks.css";
import "./components/TableResultExample.css";
import "./index.css";
import { inspectletController } from "./services/inspectlet";

inspectletController?.install();

const root = document.getElementById("root");
const app = <React.StrictMode><BrowserRouter><PublicLimitsProvider><AppShell /></PublicLimitsProvider></BrowserRouter></React.StrictMode>;
if (root.dataset.prerendered === "true") {
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}
