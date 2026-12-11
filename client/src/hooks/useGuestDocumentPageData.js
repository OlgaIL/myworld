import { useMemo } from "react";
import { getGuestDocumentFileUrl } from "../services/api";

export function getGuestDocumentResult(document) {
  return {
    id: document.id,
    formulaGuest: true,
    formulas: document.formulas || null,
    status: document.status,
    title: document.title || "Запись",
    displayTitle: document.displayTitle || document.title || "Запись",
    summary: document.summary || "",
    category: document.category || "",
    section: document.section || "",
    topic: document.topic || "",
    tags: Array.isArray(document.tags) ? document.tags : [],
    text: document.text || "",
    cleanText: document.cleanText || "",
    codeReview: document.codeReview || null,
    documentLinks: document.documentLinks || null,
    textQuality: document.textQuality || "",
    notes: document.notes || "",
    formattedContent: document.formattedContent || null,
    formattedIsRedundant: document.formattedIsRedundant === true,
    hasTable: Boolean(document.hasTable),
    hasFormulas: Boolean(document.hasFormulas),
    hasRecognitionErrors: Boolean(document.hasRecognitionErrors),
    corrections: Array.isArray(document.corrections) ? document.corrections : [],
    error: document.error || null,
    createdAt: document.createdAt || null
  };
}

export function useGuestDocumentPageData(document) {
  return useMemo(() => {
    if (!document) {
      return {
        photo: null,
        info: null
      };
    }

    const fileUrl = getGuestDocumentFileUrl(document.id, document.updatedAt || document.filename);

    return {
      photo: {
        name: fileUrl,
        url: fileUrl
      },
      info: getGuestDocumentResult(document)
    };
  }, [document]);
}
