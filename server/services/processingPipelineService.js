import fs from "node:fs/promises";
import sharp from "sharp";
import {
  OPENAI_MODEL,
  TIMEWEB_AI_ENABLED,
  TIMEWEB_BASE_URL,
  TIMEWEB_MODEL,
  TIMEWEB_TIMEOUT_MS,
  TIMEWEB_MAX_TOKENS,
  PROCESSING_FREE_AI_PROVIDER,
  PROCESSING_FREE_MODE,
  PROCESSING_FREE_OCR_PROVIDER,
  PROCESSING_GUEST_AI_PROVIDER,
  PROCESSING_GUEST_MODE,
  PROCESSING_GUEST_OCR_PROVIDER,
  PROCESSING_MODE_OVERRIDE,
  PROCESSING_PAID_AI_PROVIDER,
  PROCESSING_PAID_MODE,
  PROCESSING_PAID_OCR_PROVIDER,
  PROCESSING_STANDARD_AI_PROVIDER,
  PROCESSING_STANDARD_OCR_PROVIDER,
  YANDEX_AI_TIMEOUT_MS,
  YANDEX_GPT_MODEL_URI,
  YANDEX_OCR_LANGUAGE_CODES,
  YANDEX_OCR_MODEL
} from "../config/env.js";
import { OPENAI_API_KEY, TIMEWEB_API_KEY, YANDEX_API_KEY, YANDEX_FOLDER_ID } from "../config/private-env.js";
import { isTimewebWorksheetEnabled, safeTimewebSettings } from "../config/timeweb.js";
import { detectNumberedWorksheet } from "../utils/numberedWorksheet.js";
import { detectEquationReview } from "../utils/equationReview.js";
import { matchesOcrLayout } from "../utils/ocrLayout.js";
import * as aiService from "./aiService.js";
import { processTimeweb } from "./timewebAiService.js";
import { runMeasuredLlmAttempt } from "./llmAttemptMetricsService.js";
import ocrService from "./ocrService.js";
import { applyLocalRequisiteResult } from "./requisiteProcessingService.js";
import { applyStatementHeadingOrder } from "./statementHeadingPreviewService.js";

export const PROCESSING_PIPELINES = {
  FAST: "fast",
  STANDARD: "standard"
};

const STANDARD_OCR_PROVIDERS = new Set(["google", "yandex"]);
const STANDARD_AI_PROVIDERS = new Set(["openai", "yandex", "timeweb"]);

export function getTimewebOptions() {
  return { enabled: TIMEWEB_AI_ENABLED, apiKey: TIMEWEB_API_KEY, baseURL: TIMEWEB_BASE_URL,
    model: TIMEWEB_MODEL, timeoutMs: TIMEWEB_TIMEOUT_MS, maxTokens: TIMEWEB_MAX_TOKENS };
}

export function getTimewebSettings() {
  return safeTimewebSettings(getTimewebOptions());
}

function hasActiveExtendedAccess(user) {
  const accessExpiresAt = user?.accessExpiresAt ?? user?.access_expires_at ?? null;
  const expiresAtTime = accessExpiresAt ? new Date(accessExpiresAt).getTime() : 0;
  return Boolean(expiresAtTime && expiresAtTime > Date.now());
}

function hasUnlimitedAccess(user) {
  return Boolean(user?.processingEnabled ?? user?.processing_enabled);
}

function isKnownPipeline(mode) {
  return mode === PROCESSING_PIPELINES.FAST || mode === PROCESSING_PIPELINES.STANDARD;
}

function normalizePipeline(mode, fallback) {
  return isKnownPipeline(mode) ? mode : fallback;
}

function normalizeProvider(provider, allowedProviders, fallback) {
  return allowedProviders.has(provider) ? provider : fallback;
}

function resolveAudienceMode(user, audience) {
  if (audience === "guest") {
    return normalizePipeline(PROCESSING_GUEST_MODE, PROCESSING_PIPELINES.FAST);
  }

  if (audience === "paid" || hasUnlimitedAccess(user) || hasActiveExtendedAccess(user)) {
    return normalizePipeline(PROCESSING_PAID_MODE, PROCESSING_PIPELINES.STANDARD);
  }

  if (audience === "free") {
    return normalizePipeline(PROCESSING_FREE_MODE, PROCESSING_PIPELINES.FAST);
  }

  if (!user) {
    return normalizePipeline(PROCESSING_GUEST_MODE, PROCESSING_PIPELINES.FAST);
  }

  return normalizePipeline(PROCESSING_FREE_MODE, PROCESSING_PIPELINES.FAST);
}

function resolveAudience(user, audience) {
  if (audience === "guest" || !user) {
    return "guest";
  }

  if (audience === "paid" || hasUnlimitedAccess(user) || hasActiveExtendedAccess(user)) {
    return "paid";
  }

  return "free";
}

export function resolveProcessingPipeline(user = null, options = {}) {
  if (isKnownPipeline(PROCESSING_MODE_OVERRIDE)) {
    return PROCESSING_MODE_OVERRIDE;
  }

  const preferredMode = user?.processingMode ?? user?.processing_mode ?? null;

  if (isKnownPipeline(preferredMode)) {
    return preferredMode;
  }

  return resolveAudienceMode(user, options.audience);
}

function getStandardProvidersForAudience(audience) {
  if (audience === "guest") {
    return {
      ocrProvider: PROCESSING_GUEST_OCR_PROVIDER,
      aiProvider: PROCESSING_GUEST_AI_PROVIDER
    };
  }

  if (audience === "paid") {
    return {
      ocrProvider: PROCESSING_PAID_OCR_PROVIDER,
      aiProvider: PROCESSING_PAID_AI_PROVIDER
    };
  }

  return {
    ocrProvider: PROCESSING_FREE_OCR_PROVIDER,
    aiProvider: PROCESSING_FREE_AI_PROVIDER
  };
}

export function getProcessingPipelineForUser(user = null, options = {}) {
  const pipeline = resolveProcessingPipeline(user, options);
  const audience = resolveAudience(user, options.audience);
  const standardProviders = getStandardProvidersForAudience(audience);
  const standardOcrProvider = normalizeProvider(PROCESSING_STANDARD_OCR_PROVIDER, STANDARD_OCR_PROVIDERS, "yandex");
  const standardAiProvider = normalizeProvider(PROCESSING_STANDARD_AI_PROVIDER, STANDARD_AI_PROVIDERS, "yandex");
  const ocrProvider = pipeline === PROCESSING_PIPELINES.STANDARD
    ? normalizeProvider(standardProviders.ocrProvider, STANDARD_OCR_PROVIDERS, standardOcrProvider)
    : "openai";
  const aiProvider = pipeline === PROCESSING_PIPELINES.STANDARD
    ? normalizeProvider(standardProviders.aiProvider, STANDARD_AI_PROVIDERS, standardAiProvider)
    : "openai";

  return {
    pipeline,
    audience,
    ocrProvider,
    aiProvider,
    ocrLanguageCodes: ocrProvider === "yandex" ? YANDEX_OCR_LANGUAGE_CODES : [],
    ocrModel: ocrProvider === "yandex" ? YANDEX_OCR_MODEL : ""
  };
}

export function getCurrentProcessingPipeline() {
  return getProcessingPipelineForUser(null, { audience: "guest" });
}

export function canProcessImageWithPipeline(pipeline) {
  return pipeline.pipeline === PROCESSING_PIPELINES.FAST && pipeline.aiProvider === "openai";
}

export async function processImageWithPipeline(imagePath, pipeline, { trigger = "upload", persistMetrics } = {}) {
  return runMeasuredLlmAttempt({
    pipeline,
    trigger,
    inputKind: "image",
    persist: persistMetrics,
    execute: () => aiService.processImage(imagePath, {
      provider: pipeline.aiProvider,
      openAiApiKey: OPENAI_API_KEY,
      model: OPENAI_MODEL
    })
  });
}

export async function recognizeWithPipeline(imagePath, pipeline, { captureLayout = false } = {}) {
  return ocrService.recognize(imagePath, {
    captureLayout,
    provider: pipeline.ocrProvider,
    apiKey: YANDEX_API_KEY,
    folderId: YANDEX_FOLDER_ID,
    languageCodes: pipeline.ocrLanguageCodes,
    model: pipeline.ocrModel
  });
}

async function enrichWithMathImage(text, { worksheet, equation }, layout, sourceImage) {
  let imageUrl;
  try {
    const image = await fs.readFile(sourceImage.path);
    if (matchesOcrLayout(layout, image)) {
      const crop = equation?.crop ?? worksheet?.crop;
      const content = crop ? await sharp(image).extract(crop).png().toBuffer() : image;
      const mimeType = crop ? "image/png" : sourceImage.mimeType;
      imageUrl = `data:${mimeType};base64,${content.toString("base64")}`;
    }
  } catch { /* Treat an unreadable source like unavailable visual evidence. */ }
  if (!imageUrl) {
    const code = equation ? "EQUATION_IMAGE_UNAVAILABLE" : "WORKSHEET_IMAGE_UNAVAILABLE";
    return aiService.errorResult(code, { errorCode: code });
  }
  return processTimeweb(text, {
    timeweb: getTimewebOptions(),
    worksheet: worksheet ? { ...worksheet, imageUrl } : null,
    equation: equation ? { ...equation, imageUrl } : null
  });
}

export async function enrichWithPipeline(text, pipeline, {
  trigger = "upload", persistMetrics, layout = null, layoutVerified = false, sourceImage = null
} = {}) {
  const canCheckMath = isTimewebWorksheetEnabled() && pipeline.pipeline === PROCESSING_PIPELINES.STANDARD
    && pipeline.ocrProvider === "google" && pipeline.aiProvider === "timeweb" && layoutVerified && layout?.text === text
    && sourceImage?.path && ["image/jpeg", "image/png", "image/webp"].includes(sourceImage.mimeType);
  const worksheet = canCheckMath ? detectNumberedWorksheet(layout) : null;
  const equation = canCheckMath && !worksheet ? detectEquationReview(layout) : null;
  if (worksheet || equation) {
    return runMeasuredLlmAttempt({
      pipeline, trigger, inputKind: "image", persist: persistMetrics,
      execute: () => enrichWithMathImage(text, { worksheet, equation }, layout, sourceImage)
    });
  }

  const result = await runMeasuredLlmAttempt({
    pipeline,
    trigger,
    inputKind: "text",
    persist: persistMetrics,
    execute: () => aiService.process(text, {
      provider: pipeline.aiProvider,
      apiKey: YANDEX_API_KEY,
      folderId: YANDEX_FOLDER_ID,
      modelUri: YANDEX_GPT_MODEL_URI,
      timeoutMs: YANDEX_AI_TIMEOUT_MS,
      timeweb: getTimewebOptions(),
      openAiApiKey: OPENAI_API_KEY,
      model: OPENAI_MODEL
    })
  });
  const structured = applyLocalRequisiteResult(text, result, layout, { pipeline });
  return applyStatementHeadingOrder(text, structured, layout, { pipeline, sourceVerified: layoutVerified });
}

export async function recognizeWithCurrentPipeline(imagePath) {
  return recognizeWithPipeline(imagePath, getCurrentProcessingPipeline());
}

export async function enrichWithCurrentPipeline(text) {
  return enrichWithPipeline(text, getCurrentProcessingPipeline());
}
