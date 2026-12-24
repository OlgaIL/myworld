import { useCallback, useEffect, useState } from "react";
import { suggestInstallationAfterRecognition } from "../services/appInstallation";
import {
  getGuestDocument,
  retryGuestDocumentProcessing,
  setGuestDocumentCorrectionApplied,
  uploadGuestPhoto
} from "../services/api";

const DEFAULT_GUEST_ACCESS = {
  documentLimit: null,
  documentsUsed: 0,
  documentsRemaining: null,
  uploadAllowed: true
};

export function useGuestDocument(enabled = true) {
  const [guestDocument, setGuestDocument] = useState(null);
  const [guestDocuments, setGuestDocuments] = useState([]);
  const [guestAccess, setGuestAccess] = useState(DEFAULT_GUEST_ACCESS);
  const [loading, setLoading] = useState(enabled);

  const loadGuestDocument = useCallback(async () => {
    if (!enabled) {
      setGuestDocument(null);
      setGuestDocuments([]);
      setGuestAccess(DEFAULT_GUEST_ACCESS);
      setLoading(false);
      return null;
    }

    try {
      setLoading(true);
      const guestState = await getGuestDocument();
      const documents = Array.isArray(guestState?.documents) ? guestState.documents : [];
      setGuestDocuments(documents);
      setGuestDocument(guestState?.document || documents[0] || null);
      setGuestAccess(guestState?.access || DEFAULT_GUEST_ACCESS);
      return guestState || null;
    } catch (error) {
      console.error("Ошибка загрузки guest document:", error);
      setGuestDocument(null);
      setGuestDocuments([]);
      setGuestAccess(DEFAULT_GUEST_ACCESS);
      return null;
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  async function addGuestDocument(file, options = {}) {
    const guestState = await uploadGuestPhoto(file, options);
    suggestInstallationAfterRecognition(guestState?.document);
    const documents = Array.isArray(guestState?.documents) ? guestState.documents : [];
    setGuestDocuments(documents);
    setGuestDocument(guestState?.document || documents[0] || null);
    setGuestAccess(guestState?.access || DEFAULT_GUEST_ACCESS);
    return guestState;
  }

  async function retryGuestDocument(id) {
    const guestState = await retryGuestDocumentProcessing(id);
    const documents = Array.isArray(guestState?.documents) ? guestState.documents : [];
    suggestInstallationAfterRecognition(documents.find(document => String(document.id) === String(id)));
    setGuestDocuments(documents);
    setGuestDocument(guestState?.document || documents[0] || null);
    setGuestAccess(guestState?.access || DEFAULT_GUEST_ACCESS);
    return guestState;
  }

  async function setGuestCorrectionApplied(documentId, correctionId, applied) {
    const guestState = await setGuestDocumentCorrectionApplied(documentId, correctionId, applied);
    const documents = Array.isArray(guestState?.documents) ? guestState.documents : [];
    setGuestDocuments(documents);
    setGuestDocument(guestState?.document || documents[0] || null);
    setGuestAccess(guestState?.access || DEFAULT_GUEST_ACCESS);
    return guestState;
  }

  useEffect(() => {
    loadGuestDocument();
  }, [loadGuestDocument]);

  return {
    guestDocument,
    guestDocuments,
    guestAccess,
    guestLoading: loading,
    addGuestDocument,
    retryGuestDocument,
    setGuestCorrectionApplied,
    reloadGuestDocument: loadGuestDocument
  };
}
