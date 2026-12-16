import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mapGuestDocumentInfo } from "../utils/guest.js";
import { mapPhotoInfo } from "../utils/photos.js";
import { buildRecognizedResult, shortNumericResult } from "./partialProcessingService.js";
import { extractDocumentTables } from "./documentTableService.js";
import { collectFormulaResult, publicFormulaState, recognizeFormulaFragments } from "./documentFormulaService.js";
import { detectFormulas } from "../utils/formulaDetection.js";
import { enrichWithVerifiedOcrLayout, recognizeVerifiedOcr } from "./ocrLayoutService.js";
import { codeOnlyProcessingResult, reviewDocumentCodes } from "./documentCodeService.js";
import { reviewDocumentLinks } from "./documentLinkService.js";
import { canProcessImageWithPipeline, getProcessingPipelineForUser,
  processImageWithPipeline, recognizeWithPipeline } from "./processingPipelineService.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const mimeTypes = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
export const audiences = ["guest", "free", "paid"];

function reviewRecord(id, text, result, status) {
  const value = status === "recognized" ? buildRecognizedResult(text, result.error) : result;
  return {
    id: String(id), filename: String(id), status, ocr_text: text, clean_text: value.cleanText,
    code_review: result.codeReview || null,
    document_links: result.documentLinks || null,
    title: value.title, summary: value.summary, category: value.category,
    section: value.section, topic: value.topic, tags: value.tags,
    formatted_content: value.formattedContent, has_table: value.hasTable,
    has_formulas: value.hasFormulas, has_recognition_errors: value.hasRecognitionErrors,
    corrections: value.corrections, text_quality: value.textQuality,
    ai_notes: value.aiNotes ?? value.notes, error_message: value.errorMessage ?? value.error
  };
}

// Use the product's public projection without inserting a user document.
function mapReviewRecord(record, audience) {
  return audience === "guest" ? mapGuestDocumentInfo(record) : mapPhotoInfo(record, { includeTableContent: true });
}

export function mapOcrReviewResult(id, text, result = {}, status = "processed", audience = "free") {
  return mapReviewRecord(reviewRecord(id, text, result, status), audience);
}

export function createOcrReviewService({ manifestPath = process.env.OCR_REVIEW_MANIFEST_PATH
  || path.join(root, "outputs/ocr-review-dataset/manifest.json"),
  recognize = recognizeWithPipeline, enrich, processImage = processImageWithPipeline,
  extractTables = extractDocumentTables, reviewCodes = reviewDocumentCodes, recognizeFormulas = recognizeFormulaFragments,
  reviewLinks = reviewDocumentLinks, getPipeline = getProcessingPipelineForUser } = {}) {
  async function dataset() {
    const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
    if (manifest.version !== 1 || !Array.isArray(manifest.cases) || manifest.cases.length > 100) throw new Error("INVALID_DATASET");
    const ids = manifest.cases.map((item) => String(item.id));
    if (new Set(ids).size !== ids.length || ids.some((id) => !/^[\w-]{1,80}$/u.test(id))) throw new Error("INVALID_DATASET");
    return manifest;
  }
  async function image(id) {
    const item = (await dataset()).cases.find((entry) => String(entry.id) === id);
    if (!item) throw Object.assign(new Error("CASE_NOT_FOUND"), { status: 404 });
    const directory = await fs.realpath(path.dirname(manifestPath));
    const filename = await fs.realpath(path.resolve(directory, item.image));
    const relative = path.relative(directory, filename);
    const mime = mimeTypes[path.extname(filename).toLowerCase()];
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative) || !mime
      || !(await fs.stat(filename)).isFile()) throw new Error("UNSAFE_CASE_IMAGE");
    return { path: filename, mime };
  }
  const runs = new WeakMap();
  function runFormulas(run, manual) {
    const selected = manual ? run.candidates : run.candidates.filter(item => item.confidence === "clear");
    if (!selected.length) return;
    const previous = run.formulas;
    run.formulas = { ...previous, status: "processing", attempts: previous.attempts + 1, leaseUntil: Date.now() + 120000 };
    const current = run.formulas;
    void (async () => {
      const source = await fs.readFile(run.record.storage_path);
      Object.assign(current, await collectFormulaResult({ image: source, layout: run.layout, candidates: selected,
        hasSuggested: previous.hasSuggested, known: previous.items, manual, recognize: recognizeFormulas }));
    })().catch(() => { current.status = "error"; });
  }
  return {
    async list() {
      return { cases: (await dataset()).cases.map((item) => ({ id: String(item.id), name: String(item.name || `Фото ${item.id}`) })),
        profiles: Object.fromEntries(audiences.map((audience) => [audience, getPipeline({}, { audience })])) };
    },
    image,
    async process(id, audience) {
      if (!audiences.includes(audience)) throw Object.assign(new Error("INVALID_PROFILE"), { status: 400 });
      const file = await image(id);
      const pipeline = getPipeline({}, { audience });
      const startedAt = Date.now();
      const options = { persistMetrics: async () => {} };
      const finish = (info) => ({ info, pipeline, durationMs: Date.now() - startedAt });
      let text = "", result, layout, candidates = [];
      if (canProcessImageWithPipeline(pipeline)) {
        result = await processImage(file.path, pipeline, options);
        text = result.ocrText || result.cleanText || "";
        if (result.error) return finish(mapOcrReviewResult(id, "", result, "error", audience));
        result = shortNumericResult(text) || result;
        if (text.trim().length < 10 && result.textQuality === "no_meaningful_text") {
          return finish(mapOcrReviewResult(id, text, {}, "no_text", audience));
        }
      } else {
        const ocr = await recognizeVerifiedOcr(file.path, pipeline, { recognize });
        if (ocr.error) throw new Error("OCR_FAILED");
        text = ocr.text;
        layout = ocr.layout;
        const sourceImage = { path: file.path, mimeType: file.mime };
        const [codeReview, documentLinks] = await Promise.all([
          reviewCodes(layout, sourceImage), reviewLinks(layout, sourceImage)
        ]);
        candidates = codeReview?.codeOnly ? [] : detectFormulas(layout);
        const numericResult = shortNumericResult(text);
        if (text.trim().length < 10 && !numericResult && !codeReview && !candidates.length && !documentLinks) {
          return finish(mapOcrReviewResult(id, text, {}, "no_text", audience));
        }
        const enrichment = codeReview?.codeOnly ? codeOnlyProcessingResult(text, codeReview) : numericResult || await enrichWithVerifiedOcrLayout(text, pipeline, {
          ...options, layout, sourceImage, enrich
        });
        result = { ...enrichment, codeReview, documentLinks };
      }
      const record = reviewRecord(id, text, result, result.error ? "recognized" : "processed");
      const run = { record: { ...record, storage_path: file.path, mime_type: file.mime }, layout, candidates };
      if (candidates.length) {
        run.formulas = { status: "suggested", attempts: 0, hasSuggested: candidates.some(item => item.confidence === "suggested") };
        runFormulas(run, false);
        record.formulas = publicFormulaState(run.formulas, Date.now(), record.clean_text);
      }
      const info = mapReviewRecord(record, audience);
      runs.set(info, run);
      return finish(info);
    },
    formulas(id, info, start = false) {
      const run = runs.get(info);
      if (!run || run.record.id !== id) throw new Error("OCR_REVIEW_RUN_EXPIRED");
      const current = publicFormulaState(run.formulas, Date.now(), run.record.clean_text);
      if (start && current?.canRetry && (current.status === "suggested" || current.status === "error"
        || current.status === "ready" && current.hasSuggested)) runFormulas(run, true);
      return publicFormulaState(run.formulas, Date.now(), run.record.clean_text);
    },
    async tables(id, info, attempt = 1) {
      const run = runs.get(info);
      if (!run || run.record.id !== id) throw new Error("OCR_REVIEW_RUN_EXPIRED");
      let result;
      try {
        result = await extractTables(run.record, { layout: run.layout, loadLayout: async () => null,
          resolveImage: async () => (await image(id)).path });
      } catch {
        result = { status: "error", code: "TABLE_PROCESSING_FAILED" };
      }
      Object.assign(run.record, {
        table_status: result.status,
        table_content: result.content || null,
        table_error_code: result.code || null,
        table_attempts: attempt,
        table_retry_after: result.retryAfter || null,
        table_processing_context: result.tableContext || null,
        table_extracted_at: new Date()
      });
      return mapPhotoInfo(run.record, { includeTableContent: true });
    }
  };
}
