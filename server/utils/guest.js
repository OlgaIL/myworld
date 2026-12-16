import { GUEST_DOCUMENT_LIMIT, GUEST_DOCUMENT_TTL_HOURS } from "../config/env.js";
import { formatAiNotesForDisplay } from "./aiNotes.js";
import { withRecognizedTitle } from "./recognizedTitle.js";
import { isTableSuspected } from "./tableDetection.js";
import { arePlainParagraphsIdentical, canAssessFormattedDuplicate, promoteDocumentTitle } from "../../shared/formattedVariantRules.mjs";
import {
  getEffectiveTextContent,
  getStoredTextCorrections,
  toPublicTextCorrections
} from "./textCorrections.js";

export const GUEST_SESSION_COOKIE_NAME = "guest_session_token";

export function parseCookies(cookieHeader = "") {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((acc, part) => {
      const separatorIndex = part.indexOf("=");

      if (separatorIndex === -1) {
        return acc;
      }

      const key = part.slice(0, separatorIndex).trim();
      const value = part.slice(separatorIndex + 1).trim();
      acc[key] = decodeURIComponent(value);
      return acc;
    }, {});
}

export function mapGuestDocumentInfo(document) {
  document = withRecognizedTitle(document);
  const improvementRequest = document.improvement_request_id
    ? {
        id: String(document.improvement_request_id),
        status: document.improvement_request_status,
        createdAt: document.improvement_request_created_at,
        updatedAt: document.improvement_request_updated_at
      }
    : null;
  const storedContent = document.formatted_content && Array.isArray(document.formatted_content.blocks)
    ? document.formatted_content
    : null;
  const corrections = getStoredTextCorrections(document.corrections);
  const effective = getEffectiveTextContent(storedContent, corrections, document.ocr_text);
  const cleanText = effective.cleanText || document.clean_text || "";
  const hasTable = !document.code_review?.codeOnly && isTableSuspected(document);
  const formattedIsRedundant = canAssessFormattedDuplicate({
    status: document.status, hasTable,
    tableStatus: document.table_status, tableContent: document.table_content
  }) && arePlainParagraphsIdentical(
    promoteDocumentTitle(effective.formattedContent, document.title), cleanText || document.ocr_text || ""
  );

  return {
    id: String(document.id),
    filename: document.filename,
    status: document.status,
    text: document.ocr_text || "",
    cleanText,
    codeReview: document.code_review || null,
    documentLinks: document.document_links || null,
    title: document.title || "",
    displayTitle: document.display_title || document.title || "Запись",
    summary: document.summary || "",
    category: document.category || "",
    section: document.section || "",
    topic: document.topic || "",
    tags: Array.isArray(document.tags) ? document.tags : [],
    textQuality: document.text_quality || "",
    notes: formatAiNotesForDisplay(document.ai_notes),
    formattedContent: null,
    formattedIsRedundant,
    hasTable,
    hasFormulas: Boolean(document.has_formulas || document.formulas?.items?.length),
    formulas: document.formulas || null,
    hasRecognitionErrors: Boolean(document.has_recognition_errors),
    corrections: toPublicTextCorrections(corrections),
    error: document.error_message || null,
    createdAt: document.created_at,
    updatedAt: document.updated_at,
    expiresAt: document.expires_at,
    improvementRequest
  };
}

export function isGuestDocumentExpired(document, now = new Date()) {
  if (!document?.expires_at) {
    return true;
  }

  return new Date(document.expires_at).getTime() <= now.getTime();
}

export function getGuestDocumentAccess(session) {
  const documentsUsed = Number(session?.documents_used || 0);
  const documentsRemaining = Math.max(GUEST_DOCUMENT_LIMIT - documentsUsed, 0);

  return {
    documentLimit: GUEST_DOCUMENT_LIMIT,
    documentsUsed,
    documentsRemaining,
    uploadAllowed: documentsRemaining > 0
  };
}

export function getGuestUploadGuardError(session) {
  const access = getGuestDocumentAccess(session);

  if (!access.uploadAllowed) {
    return "GUEST_LIMIT_REACHED";
  }

  return null;
}

export function getGuestDocumentExpiryDate(fromDate = new Date()) {
  const expiresAt = new Date(fromDate);
  return new Date(expiresAt.getTime() + GUEST_DOCUMENT_TTL_HOURS * 60 * 60 * 1000);
}
