import {
  AI_PROVIDER,
  GOOGLE_OCR_ENABLED,
  OCR_PROVIDER,
  OPENAI_ENABLED,
  TIMEWEB_AI_ENABLED,
  PROCESSING_ALLOWLIST_EMAILS,
  PROCESSING_ENABLED,
  YANDEX_AI_ENABLED,
  YANDEX_OCR_ENABLED
} from "../config/env.js";
import { DEFAULT_FREE_PROCESSING_LIMIT } from "../config/processingLimits.js";
import { TABLE_ATTEMPT_LIMIT } from "../config/tableLimits.js";
import { formatAiNotesForDisplay } from "./aiNotes.js";
import { withRecognizedTitle } from "./recognizedTitle.js";
import { isTableSuspected } from "./tableDetection.js";
import { tableFailurePolicy } from "./tableFailurePolicy.js";
import { analyzeTableFailure } from "./tableFailureAnalysis.js";
import {
  getEffectiveTextContent,
  getStoredTextCorrections,
  toPublicTextCorrections
} from "./textCorrections.js";

export function mapPhotoInfo(photo, { includeTableContent = false } = {}) {
  photo = withRecognizedTitle(photo);
  const storedContent = photo.formatted_content && Array.isArray(photo.formatted_content.blocks)
    ? photo.formatted_content
    : null;
  const corrections = getStoredTextCorrections(photo.corrections);
  const effective = getEffectiveTextContent(storedContent, corrections, photo.ocr_text);

  return {
    id: photo.filename,
    filename: photo.filename,
    status: photo.status,
    text: photo.ocr_text || "",
    cleanText: effective.cleanText || photo.clean_text || "",
    codeReview: photo.code_review || null,
    documentLinks: photo.document_links || null,
    title: photo.title || "",
    displayTitle: photo.display_title || photo.title || "Запись",
    summary: photo.summary || "",
    category: photo.category || "",
    section: photo.section || "",
    topic: photo.topic || "",
    tags: Array.isArray(photo.tags) ? photo.tags : [],
    textQuality: photo.text_quality || "",
    notes: formatAiNotesForDisplay(photo.ai_notes),
    formattedContent: effective.formattedContent,
    formattedAt: photo.formatted_at || null,
    hasTable: !photo.code_review?.codeOnly && isTableSuspected(photo),
    tableStatus: photo.table_status || "not_started",
    tableAttempts: Number(photo.table_attempts || 0),
    tableAttemptsLimit: TABLE_ATTEMPT_LIMIT,
    tableAttemptsRemaining: Math.max(0, TABLE_ATTEMPT_LIMIT - Number(photo.table_attempts || 0)),
    tableContent: includeTableContent ? photo.table_content || null : null,
    tableErrorCode: photo.table_error_code || null,
    tableRetryable: tableFailurePolicy(photo.table_status, photo.table_error_code, photo.table_processing_context).retryable,
    tableFailureKind: tableFailurePolicy(photo.table_status, photo.table_error_code, photo.table_processing_context).kind,
    tableNextAction: analyzeTableFailure(photo.table_status, photo.table_error_code, photo.table_processing_context,
      {pageInventory:process.env.TABLE_PAGE_INVENTORY_ENABLED === "true"}).action,
    tableRetryAfter: photo.table_retry_after || null,
    tableExtractedAt: photo.table_extracted_at || null,
    hasFormulas: Boolean(photo.has_formulas || photo.formulas?.items?.length),
    formulas: photo.formulas || null,
    hasRecognitionErrors: Boolean(photo.has_recognition_errors),
    corrections: toPublicTextCorrections(corrections),
    error: photo.error_message || null,
    createdAt: photo.created_at
  };
}

export function getUserProcessingAccess(user) {
  const processingQuota = Number(user?.processingQuota ?? user?.processing_quota ?? 0);
  const processingUsed = Number(user?.processingUsed ?? user?.processing_used ?? 0);
  const processingUnlimited = Boolean(user?.processingEnabled ?? user?.processing_enabled);
  const processingRemaining = Math.max(processingQuota - processingUsed, 0);

  return {
    processingUnlimited,
    processingQuota,
    processingUsed,
    processingRemaining,
    processingAllowedByAccount: processingUnlimited || processingRemaining > 0
  };
}

export function getUserRecordAccess(user, recordsUsed) {
  const limit = Math.max(Number(
    user?.freeProcessingLimit ?? user?.free_processing_limit ?? DEFAULT_FREE_PROCESSING_LIMIT
  ), 0);
  const used = Number(recordsUsed || 0);
  const giftQuota = Math.max(Number(user?.giftProcessingQuota ?? user?.gift_processing_quota ?? 0), 0);
  const giftUsed = Math.max(Number(user?.giftProcessingUsed ?? user?.gift_processing_used ?? 0), 0);
  const giftRemaining = Math.max(giftQuota - giftUsed, 0);
  const freeUsed = Math.min(Math.max(used, 0), limit) + giftUsed;
  const remaining = Math.max(limit - Math.min(Math.max(used, 0), limit), 0) + giftRemaining;

  return {
    recordLimit: limit + giftQuota,
    giftQuota,
    giftUsed,
    giftRemaining,
    recordsUsed: used,
    recordsRemaining: remaining,
    freeLimit: limit + giftQuota,
    freeUsed,
    freeRemaining: remaining,
    recordUploadAllowed: remaining > 0
  };
}

export function getUserProductAccess(user, recordsUsed) {
  const freeAccess = getUserRecordAccess(user, recordsUsed);
  const unlimitedAccess = Boolean(user?.processingEnabled ?? user?.processing_enabled);
  const packageQuota = Number(user?.processingQuota ?? user?.processing_quota ?? 0);
  const packageUsed = Number(user?.processingUsed ?? user?.processing_used ?? 0);
  const packageRemaining = Math.max(packageQuota - packageUsed, 0);
  const totalRemaining = freeAccess.freeRemaining + packageRemaining;
  const accessExpiresAt = user?.accessExpiresAt ?? user?.access_expires_at ?? null;
  const expiresAtTime = accessExpiresAt ? new Date(accessExpiresAt).getTime() : 0;
  const extendedAccessActive = Boolean(expiresAtTime && expiresAtTime > Date.now());
  const recordUploadAllowed = unlimitedAccess || extendedAccessActive || freeAccess.recordUploadAllowed || packageRemaining > 0;

  return {
    ...freeAccess,
    packageQuota,
    packageUsed,
    packageRemaining,
    paidLimit: packageQuota,
    paidUsed: packageUsed,
    paidRemaining: packageRemaining,
    totalRemaining,
    packageAccessActive: packageRemaining > 0,
    recordUploadAllowed,
    unlimitedAccess,
    accessExpiresAt,
    extendedAccessActive
  };
}

function isOcrProviderEnabled(provider = OCR_PROVIDER) {
  if (provider === "google") {
    return GOOGLE_OCR_ENABLED;
  }

  if (provider === "yandex") {
    return YANDEX_OCR_ENABLED;
  }

  if (provider === "openai") {
    return OPENAI_ENABLED;
  }

  return false;
}

function isAiProviderEnabled(provider = AI_PROVIDER) {
  if (provider === "timeweb") return TIMEWEB_AI_ENABLED;
  if (provider === "yandex") {
    return YANDEX_AI_ENABLED;
  }

  if (provider === "openai") {
    return OPENAI_ENABLED;
  }

  return false;
}

export function getProcessingGuardError(user, providers = {}) {
  if (!PROCESSING_ENABLED) {
    return "PROCESSING_DISABLED";
  }

  if (PROCESSING_ALLOWLIST_EMAILS.length > 0) {
    const userEmail = user?.email?.toLowerCase();

    if (!userEmail || !PROCESSING_ALLOWLIST_EMAILS.includes(userEmail)) {
      return "PROCESSING_NOT_ALLOWED";
    }
  }

  const ocrProvider = providers.ocrProvider || OCR_PROVIDER;
  const aiProvider = providers.aiProvider || AI_PROVIDER;

  if (!isOcrProviderEnabled(ocrProvider)) {
    return `${ocrProvider.toUpperCase()}_OCR_DISABLED`;
  }

  if (!isAiProviderEnabled(aiProvider)) {
    return `${aiProvider.toUpperCase()}_AI_DISABLED`;
  }

  return null;
}

export function getProcessingServiceGuardError(providers = {}) {
  if (!PROCESSING_ENABLED) {
    return "PROCESSING_DISABLED";
  }

  const ocrProvider = providers.ocrProvider || OCR_PROVIDER;
  const aiProvider = providers.aiProvider || AI_PROVIDER;

  if (!isOcrProviderEnabled(ocrProvider)) {
    return `${ocrProvider.toUpperCase()}_OCR_DISABLED`;
  }

  if (!isAiProviderEnabled(aiProvider)) {
    return `${aiProvider.toUpperCase()}_AI_DISABLED`;
  }

  return null;
}
