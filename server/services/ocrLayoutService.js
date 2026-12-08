import fs from "node:fs/promises";
import { query } from "../db/index.js";
import { matchesOcrLayout } from "../utils/ocrLayout.js";
import { normalizeOcrResult } from "../utils/ocr.js";
import { enrichWithPipeline, recognizeWithPipeline } from "./processingPipelineService.js";
import { isRequisiteLayoutEnabled } from "./requisiteProcessingService.js";
import { isStatementHeadingOrderEnabled } from "./statementHeadingPreviewService.js";
import { isTimewebWorksheetEnabled } from "../config/timeweb.js";
import { managedFile } from "./guestStorageFiles.js";
import { hasCoordinateRequisiteTable, isTableSuspected } from "../utils/tableDetection.js";

export async function loadVerifiedOcrLayout(document, {
  guest = false, runQuery = query, readImage = fs.readFile, acceptLayout
} = {}) {
  if (!document?.id || !document.storage_path) return null;
  const ownerId = guest ? document.guest_session_id : document.user_id;
  if (!ownerId) return null;
  const parent = guest ? "guest_documents" : "photos";
  const owner = guest ? "guest_session_id" : "user_id";
  const column = guest ? "guest_document_id" : "photo_id";
  try {
    const cached = await runQuery(`select l.artifact from document_ocr_layouts l
      join ${parent} d on d.id = l.${column} where d.id = $1 and d.${owner} = $2`, [document.id, ownerId]);
    const layout = cached.rows[0]?.artifact;
    if (!layout || (acceptLayout && !acceptLayout(layout))) return null;
    return matchesOcrLayout(layout, await readImage(document.storage_path)) ? layout : null;
  } catch { return null; }
}

// Older records may have verified coordinates but no table flag from processing.
export async function withCachedTableDetection(document, {
  guest = false, runQuery = query,
  readImage = async source => fs.readFile(await managedFile(source, guest ? ["guests", "legacy"] : ["users", "legacy"]))
} = {}) {
  if (document.status !== "processed" || isTableSuspected(document)
    || hasCoordinateRequisiteTable(document.formatted_content)) return document;
  const layout = await loadVerifiedOcrLayout(document, {
    guest, runQuery, readImage,
    acceptLayout: candidate => isTableSuspected(document, candidate)
  });
  return layout ? { ...document, has_table: true } : document;
}

// Retrying formatting must only read an existing, owned cache: never invoke OCR.
export async function loadRequisiteOcrLayout(document, { env = process.env, ...options } = {}) {
  if (!isRequisiteLayoutEnabled(env) && !isStatementHeadingOrderEnabled(env) && !isTimewebWorksheetEnabled(env)) return null;
  return loadVerifiedOcrLayout(document, options);
}

export async function loadPhotoOcrLayout(photo, runQuery = query) {
  if (!photo?.id || !photo.user_id) return null;
  const result = await runQuery(`select l.artifact from document_ocr_layouts l
    join photos p on p.id = l.photo_id where p.id = $1 and p.user_id = $2`, [photo.id, photo.user_id]);
  return result.rows[0]?.artifact || null;
}

export async function recognizeVerifiedOcr(imagePath, pipeline, {
  recognize = recognizeWithPipeline, readImage = fs.readFile, image
} = {}) {
  if (pipeline.ocrProvider !== "google") {
    const { text, error } = normalizeOcrResult(await recognize(imagePath, pipeline));
    return { text, error };
  }
  const source = image ?? await readImage(imagePath);
  const result = normalizeOcrResult(await recognize(imagePath, pipeline, { captureLayout: true }));
  if (!result.error && result.layout && !matchesOcrLayout(result.layout, source)) {
    throw new Error("OCR_IMAGE_CHANGED");
  }
  return result;
}

// Callers pass layouts from verified capture or the verified retry cache.
export async function enrichWithVerifiedOcrLayout(text, pipeline, {
  layout = null, trigger, persistMetrics, sourceImage, enrich = enrichWithPipeline
} = {}) {
  const result = await enrich(text, pipeline, {
    layout, layoutVerified: Boolean(layout), trigger, persistMetrics, ...(sourceImage ? { sourceImage } : {})
  });
  if (result.error || result.hasTable) return result;
  const hasTable = isTableSuspected({ ocr_text: text, formatted_content: result.formattedContent }, layout);
  return hasTable ? { ...result, hasTable } : result;
}

// Persist immediately after OCR, before the text LLM. A failed enrichment/restart
// must not throw away a paid OCR result. Ownership is checked again in the write.
export async function recognizeAndCacheOcr(document, pipeline, { guest = false,
  recognize = recognizeWithPipeline, runQuery = query, readImage = fs.readFile } = {}) {
  if (pipeline.ocrProvider !== "google") return recognizeVerifiedOcr(document.storage_path, pipeline, { recognize });
  const ownerId = guest ? document.guest_session_id : document.user_id;
  const parent = guest ? "guest_documents" : "photos";
  const owner = guest ? "guest_session_id" : "user_id";
  const column = guest ? "guest_document_id" : "photo_id";
  const cached = await runQuery(`select l.artifact from document_ocr_layouts l
    join ${parent} d on d.id = l.${column} where d.id = $1 and d.${owner} = $2`, [document.id, ownerId]);
  const image = await readImage(document.storage_path);
  const layout = cached.rows[0]?.artifact;
  if (matchesOcrLayout(layout, image)) return { text: layout.text, error: null, layout, reused: true };
  const result = await recognizeVerifiedOcr(document.storage_path, pipeline, { recognize, image });
  if (result.error || !result.layout) return result;
  const saved = await runQuery(`insert into document_ocr_layouts (${column}, artifact)
    select id, $3::jsonb from ${parent} where id = $1 and ${owner} = $2
    on conflict (${column}) do update set artifact = excluded.artifact, created_at = now()
    returning id`, [document.id, ownerId, JSON.stringify(result.layout)]);
  if (!saved.rows.length) throw new Error("OCR_DOCUMENT_GONE");
  return result;
}
