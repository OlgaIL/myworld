// DEV-only visual fixture. Every API call is handled in memory.
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import { AuthProvider } from "../../src/contexts/AuthContext";
import App from "../../src/pages/App";
import "../../src/index.css";

if (!import.meta.env.DEV) throw Error("DEV_ONLY_HARNESS");
const user = { id: "synthetic-batch-layout", displayName: "Учебный аккаунт", recordLimit: 10, recordsUsed: 1,
  packageRemaining: 9, processingAllowed: true, recordUploadAllowed: true,
  legalVersion: "2026-07-15", legalAcceptedAt: "2026-11-08" };
const params = new URLSearchParams(location.search);
const empty = params.get("empty") === "1";
const guest = params.has("guest");
const uploadDemo = guest || params.has("upload");
const demoFileCount = params.has("batch") ? 2 : 1;
const photo = { name: "synthetic-batch-layout.jpg", displayTitle: "Учебная запись",
  status: "processed", cleanText: "Учебный текст", createdAt: "2026-11-08T09:00:00Z",
  url: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="240"><rect width="180" height="240" fill="#eef2f7"/><path d="M25 65h130M25 90h115M25 115h130M25 140h90" stroke="#a1aec2" stroke-width="4" stroke-linecap="round"/></svg>')}` };
const archivePhotos = Array.from({ length: empty ? 0 : params.has("upload") ? 5 : 1 }, (_, index) => ({
  ...photo, name: index ? `demo-archive-${index}.jpg` : photo.name,
  displayTitle: index ? `Учебная запись ${index + 1}` : photo.displayTitle
}));
const demoDocumentId = archivePhotos.length + 1;
const archiveDocument = (record, id) => ({ id, title: record.displayTitle, coverFilename: record.name,
  archiveAt: record.createdAt, pageCount: 1, statusCounts: { [record.status]: 1 } });
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
let guestDocument = null;
const savedPhotos = new Map();
let uploadBatch = null;

function uploadedDocuments() {
  const documents = new Map();
  for (const record of savedPhotos.values()) {
    const document = documents.get(record.documentId) || {
      ...archiveDocument(record, record.documentId), pageCount: 0, statusCounts: {},
      availableActions: { delete: true, append: true }, searchPages: []
    };
    document.pageCount++;
    document.statusCounts[record.status] = (document.statusCounts[record.status] || 0) + 1;
    document.searchPages.push({ ...record, filename: record.name });
    documents.set(record.documentId, document);
  }
  return documents;
}

function guestState() {
  const documents = guestDocument ? [guestDocument] : [];
  return { document: guestDocument, documents, access: { documentLimit: 3, documentsUsed: documents.length, uploadAllowed: true } };
}

axios.defaults.adapter = async config => {
  const path = new URL(config.url, location.origin).pathname;
  let data;
  if (path === "/api/me") data = guest ? null : { ...user, recordsUsed: archivePhotos.length, totalRemaining: 9 };
  else if (path === "/api/photos-metadata") data = [...archivePhotos, ...savedPhotos.values()];
  else if (path === "/api/documents") {
    data = { documents: [...archivePhotos.map((record, index) => archiveDocument(record, index + 1)),
      ...uploadedDocuments().values()] };
  }
  else if (path.startsWith("/api/documents/")) {
    const document = uploadedDocuments().get(Number(path.split("/").at(-1)));
    data = { document, pages: document.searchPages };
  }
  else if (path === "/api/auth-providers" || path === "/api/improvement-requests") data = [];
  else if (path.endsWith("/improvement-requests")) data = null;
  else if (path === "/api/guest/document") data = guestState();
  else if (guest && path === "/api/guest/upload") {
    config.onUploadProgress?.({ loaded: 999, total: 1000 });
    await wait(1800);
    config.onUploadProgress?.({ loaded: 1000, total: 1000 });
    await wait(4200);
    guestDocument = { ...photo, id: "demo-guest", displayTitle: "Учебный результат" };
    data = guestState();
  }
  else if (uploadDemo && path === "/api/document-uploads") {
    const { batchId, items, mode } = JSON.parse(config.data);
    uploadBatch = { batchId, items, mode };
    data = uploadBatch;
  }
  else if (uploadBatch && path.startsWith(`/api/document-uploads/${uploadBatch.batchId}/items/`)) {
    await wait(1800);
    const item = uploadBatch.items.find(entry => entry.itemId === path.split("/").at(-1));
    const pageId = demoDocumentId + item.ordinal - 1;
    const documentId = uploadBatch.mode === "group" ? demoDocumentId : pageId;
    const filename = `demo-upload-${item.ordinal}.jpg`;
    const title = demoFileCount > 1 ? `Учебный результат · фото ${item.ordinal}` : "Учебный результат";
    savedPhotos.set(filename, { ...photo, name: filename, documentId, pageId,
      displayTitle: title, title, status: "uploaded" });
    Object.assign(item, { filename, documentId, photoId: pageId, position: item.ordinal, state: "stored" });
    data = uploadBatch;
  }
  else if (uploadBatch && /^\/api\/photos\/demo-upload-\d+\.jpg\/process$/.test(path)) {
    const record = savedPhotos.get(path.split("/").at(-2));
    record.status = "processing";
    await wait(4200);
    record.status = "processed";
    data = { status: "processed" };
  }
  else if (uploadBatch && path === `/api/document-uploads/${uploadBatch.batchId}/finish`) data = uploadBatch;
  else if (path === "/api/analytics/identity") data = { ok: true };
  else throw Error(`UNMOCKED_REQUEST: ${path}`);
  return { data, status: 200, statusText: "OK", headers: {}, config };
};

const rootElement = document.getElementById("root");

async function startDemoUpload() {
  const response = await fetch("/handwriting-examples/promotion-photo.png");
  if (!response.ok) return;
  const blob = await response.blob();
  const input = rootElement.querySelector('.upload-input[type="file"]:not(:disabled)');
  if (!input) return;
  const files = new DataTransfer();
  for (let index = 1; index <= demoFileCount; index++) {
    const fileName = demoFileCount > 1 ? `Учебное фото ${index}.png` : "Учебное фото.png";
    files.items.add(new File([blob], fileName, { type: blob.type }));
  }
  input.files = files.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

createRoot(rootElement).render(
  <>
    {uploadDemo && <button type="button" onClick={startDemoUpload} style={{ margin: "8px 16px" }}>Запустить учебную загрузку</button>}
    <MemoryRouter initialEntries={[empty || uploadDemo ? "/" : "/?intent=batch&placement=batch_hero"]}>
      <AuthProvider><Routes>
        <Route path="/" element={<App />} />
        <Route path="/documents/:documentName" element={<App />} />
      </Routes></AuthProvider>
    </MemoryRouter>
  </>
);
