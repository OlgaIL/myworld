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
import { buildTableImageGrid } from "../utils/tableImageGrid.js";
import { findSkewedTableGrid } from "../utils/skewedTableGrid.js";
import { findNumericTable, NO_MEANING_NOTE, NUMERIC_TABLE_TITLE, UNREADABLE_TEXT_TITLE } from "../utils/numericTable.js";
import { isAnswerWorksheet, recoverAnswerWorksheet } from "../utils/answerWorksheet.js";
import { formattedContentToText } from "../utils/textCorrections.js";
import {
  keepReadablePage, mayContainClippedSpread, mayHaveDetachedQuizNumbers, readablePageOfSpread, restoreNumberedQuiz
} from "../utils/photographedDocumentStructure.js";

async function recoverWorksheet(layout, path, readImage = fs.readFile) {
  if (!path || !isAnswerWorksheet(layout?.text)) return null;
  try { return await recoverAnswerWorksheet(layout, await readImage(path)); }
  catch { return null; }
}

export async function withRecoveredDocumentStructure(document, { guest = false } = {}) {
  if (document.status !== "processed" || (!isAnswerWorksheet(document.ocr_text)
    && !mayContainClippedSpread(document.ocr_text) && !mayHaveDetachedQuizNumbers(document.ocr_text))) return document;
  let image;
  const layout = await loadVerifiedOcrLayout(document, {
    guest,
    acceptLayout: cached => cached.text === document.ocr_text,
    readImage: async source => {
      image = await fs.readFile(await managedFile(source, guest ? ["guests", "legacy"] : ["users", "legacy"]));
      return image;
    }
  });
  const readablePage = readablePageOfSpread(layout);
  const recovered = readablePage ? keepReadablePage(document.formatted_content, readablePage)
    : restoreNumberedQuiz(document.formatted_content, layout);
  if (recovered !== document.formatted_content) {
    return { ...document, formatted_content: recovered, clean_text: formattedContentToText(recovered), corrections: [] };
  }
  const formatted = layout && await recoverWorksheet(layout, document.storage_path, async () => image);
  if (!formatted) return document;
  const cleanText = formattedContentToText(formatted);
  if (cleanText === formattedContentToText(document.formatted_content)) return document;
  return { ...document, formatted_content: formatted, clean_text: cleanText, corrections: [] };
}

async function hasImageTable(image, layout) {
  const grid = await buildTableImageGrid(image, layout);
  return grid.status === "detected" || Boolean(await findSkewedTableGrid(image, layout));
}

export async function detectVerifiedSkewedTable(source, layout) {
  if (!layout || layout.textAnnotations?.length < 7) return null;
  try {
    const image = await fs.readFile(source);
    if (!matchesOcrLayout(layout, image)) return null;
    return await findSkewedTableGrid(image, layout);
  } catch { return null; }
}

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

// Retrying formatting must only read an existing, owned cache: never invoke OCR.
export async function loadRequisiteOcrLayout(document, { env = process.env, ...options } = {}) {
  if (!isAnswerWorksheet(document?.ocr_text) && !isRequisiteLayoutEnabled(env)
    && !isStatementHeadingOrderEnabled(env) && !isTimewebWorksheetEnabled(env)) return null;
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
  const readablePage = layout?.text === text ? readablePageOfSpread(layout) : null;
  const result = await enrich(readablePage ?? text, pipeline, {
    layout: readablePage ? null : layout, layoutVerified: Boolean(layout && !readablePage),
    trigger, persistMetrics, ...(sourceImage ? { sourceImage } : {})
  });
  if (result.error) return result;
  if (readablePage) {
    const formattedContent = keepReadablePage(result.formattedContent, readablePage);
    return { ...result, formattedContent, cleanText: formattedContentToText(formattedContent),
      corrections: formattedContent === result.formattedContent ? result.corrections : [] };
  }
  if (layout?.text === text) {
    const quiz = restoreNumberedQuiz(result.formattedContent, layout);
    if (quiz !== result.formattedContent) return { ...result, formattedContent: quiz,
      cleanText: formattedContentToText(quiz), corrections: [] };
    const worksheet = await recoverWorksheet(layout, sourceImage?.path);
    if (worksheet) return { ...result, formattedContent: worksheet, cleanText: formattedContentToText(worksheet), corrections: [] };
  }
  const noMeaning = result.textQuality === "no_meaningful_text";
  const unreadableTitle = result.title === UNREADABLE_TEXT_TITLE;
  if ((noMeaning || unreadableTitle) && layout?.text === text && findNumericTable(layout)) {
    const dismissNote = noMeaning && result.notes?.toLocaleLowerCase("ru-RU").includes(NO_MEANING_NOTE);
    return { ...result, hasTable: true,
      ...(unreadableTitle ? { title: NUMERIC_TABLE_TITLE } : {}),
      ...(noMeaning ? { textQuality: "" } : {}),
      ...(dismissNote ? { notes: "" } : {}) };
  }
  if (result.hasTable) return result;
  let hasTable = isTableSuspected({ ocr_text: text, formatted_content: result.formattedContent }, layout);
  if (!hasTable && layout?.text === text && sourceImage?.path && !hasCoordinateRequisiteTable(result.formattedContent)) {
    try { hasTable = await hasImageTable(await fs.readFile(sourceImage.path), layout); }
    catch { /* The other table signals still apply. */ }
  }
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
    on conflict (${column}) do update set artifact = excluded.artifact, created_at = now(),
      formula_state = case when document_ocr_layouts.artifact->>'sourceSha256' = excluded.artifact->>'sourceSha256'
        then document_ocr_layouts.formula_state else null end
    returning id`, [document.id, ownerId, JSON.stringify(result.layout)]);
  if (!saved.rows.length) throw new Error("OCR_DOCUMENT_GONE");
  return result;
}
