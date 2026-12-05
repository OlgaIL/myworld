const PENDING_IMPROVEMENT_DOCUMENT_KEY = "word2you_pending_improvement_document";

export function rememberPendingImprovementDocument(documentId) {
  try {
    window.sessionStorage.setItem(PENDING_IMPROVEMENT_DOCUMENT_KEY, documentId);
  } catch {
    // Login should continue even when session storage is unavailable.
  }
}

export function getPendingImprovementDocument() {
  try {
    return window.sessionStorage.getItem(PENDING_IMPROVEMENT_DOCUMENT_KEY) || "";
  } catch {
    return "";
  }
}

export function clearPendingImprovementDocument() {
  try {
    window.sessionStorage.removeItem(PENDING_IMPROVEMENT_DOCUMENT_KEY);
  } catch {
    // Nothing else is required when storage is unavailable.
  }
}
