import { Router } from "express";
import { reserveTableAttempt, finishTableAttempt } from "../services/tableAttemptService.js";
import { getTableAccess } from "../config/tableLimits.js";
import { getPool, query } from "../db/index.js";
import multer from "multer";
import fs from "fs";
import path from "path";
import crypto from "node:crypto";
import { userUploadsDir } from "../config/paths.js";
import { requireAuthenticatedUser } from "../middleware/requireAuthenticatedUser.js";
import {
  createPhoto,
  findPhotoByFilenameAndUser,
  listPhotosByUser,
  updatePhotoCorrectionState,
  updatePhotoProcessingResult,
  updatePhotoProcessingResultAndRecordSuccess,
  updatePhotoStatus,
  updatePhotoTables
} from "../repositories/photosRepository.js";
import {
  canProcessImageWithPipeline,
  getProcessingPipelineForUser,
  processImageWithPipeline
} from "../services/processingPipelineService.js";
import { createRequestTimer } from "../utils/performanceLog.js";
import { getProcessingGuardError, getUserProductAccess, mapPhotoInfo } from "../utils/photos.js";
import { buildRecognizedResult, canRetryStoredEnrichment, shortNumericResult } from "../services/partialProcessingService.js";
import { withAccountOperation } from "../services/accountOperationLocks.js";
import { deletePhotosForUser } from "../services/photoDeletionService.js";
import { extractDocumentTables } from "../services/documentTableService.js";
import { isTableSuspected } from "../utils/tableDetection.js";
import { detectVerifiedSkewedTable, enrichWithVerifiedOcrLayout, recognizeAndCacheOcr, loadRequisiteOcrLayout, withRecoveredDocumentStructure } from "../services/ocrLayoutService.js";
import { readFormulaState, startDocumentFormulas, withDocumentFormulas } from "../services/documentFormulaService.js";
import { codeOnlyProcessingResult, reviewDocumentCodes } from "../services/documentCodeService.js";
import { reviewDocumentLinks } from "../services/documentLinkService.js";
import { tableFailurePolicy } from "../utils/tableFailurePolicy.js";
import { findUserById, mapUserForSession } from "../repositories/usersRepository.js";
import { measureDocumentProviderRequests, withDocumentProviderRequests } from "../services/documentProviderRequests.js";

const router = Router();

const storage = multer.diskStorage({
  destination: userUploadsDir,
  filename: (req, file, cb) => {
    const ext = file.originalname.split(".").pop();
    const uniqueName = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      const err = new Error("INVALID_FILE_TYPE");
      err.code = "INVALID_FILE_TYPE";
      cb(err);
    }
  }
});

async function requireRecordUploadAccess(req, res, next) {
  try {
    const recordsUsed = Number(req.user.recordsProcessedTotal || 0);
    const access = getUserProductAccess(req.user, recordsUsed);

    if (!access.recordUploadAllowed) {
      return res.status(409).json({
        error: "USER_RECORD_LIMIT_REACHED",
        access
      });
    }

    req.recordAccess = access;
    return next();
  } catch (error) {
    console.error("Record upload access check error:", error);
    return res.status(500).json({ error: "RECORD_ACCESS_CHECK_FAILED" });
  }
}

router.post("/api/upload", requireAuthenticatedUser, requireRecordUploadAccess, withAccountOperation(async (req, res) => {
  const timer = createRequestTimer("photo-upload");

  const err = await new Promise((resolve) => upload.single("photo")(req, res, resolve));
    if (err) {
      timer.log("multer_error", {
        errorCode: err.code || err.message
      });

      if (err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "FILE_TOO_LARGE" });
      if (err.message === "INVALID_FILE_TYPE") return res.status(400).json({ error: "INVALID_FILE_TYPE" });
      return res.status(500).json({ error: "UPLOAD_ERROR" });
    }

    if (!req.file) {
      timer.log("no_file");
      return res.status(400).json({ error: "NO_FILE" });
    }

    timer.log("file_received", {
      filename: req.file.filename,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size
    });

    try {
      const pipeline = getProcessingPipelineForUser(req.user);

      await createPhoto({
        userId: req.user.id,
        filename: req.file.filename,
        storagePath: path.join(userUploadsDir, req.file.filename),
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        status: "uploaded",
        ocrProvider: pipeline.ocrProvider,
        aiProvider: pipeline.aiProvider
      });

      timer.log("photo_created");
      res.json({ id: req.file.filename, filename: req.file.filename });
    } catch (error) {
      const filePath = path.join(userUploadsDir, req.file.filename);

      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }

      timer.log("response_failed", {
        error: error.message
      });
      console.error("DB create photo error:", error);
      res.status(500).json({ error: "PHOTO_CREATE_FAILED" });
    }
}));

router.get("/api/photos", requireAuthenticatedUser, async (req, res) => {
  try {
    const photos = await listPhotosByUser(req.user.id);
    res.json(photos.map((photo) => photo.filename));
  } catch (error) {
    console.error("List photos error:", error);
    res.status(500).json({ error: "PHOTOS_LIST_FAILED" });
  }
});

router.get("/api/photos/:name", requireAuthenticatedUser, async (req, res) => {
  try {
    const photo = await findPhotoByFilenameAndUser(req.params.name, req.user.id);

    if (!photo || !fs.existsSync(photo.storage_path)) {
      return res.status(404).json({ error: "Photo not found" });
    }

    res.sendFile(photo.storage_path);
  } catch (error) {
    console.error("Get photo file error:", error);
    res.status(500).json({ error: "PHOTO_FILE_FAILED" });
  }
});

router.post("/api/photos/delete-batch", requireAuthenticatedUser, withAccountOperation(async (req, res) => {
  try {
    return res.json(await deletePhotosForUser(req.user.id, req.body?.names));
  } catch (error) {
    console.error("Delete photos error:", { code: error.code || "PHOTO_DELETE_FAILED" });
    return res.status(error.status || 500).json({ error: error.status ? error.code : "PHOTO_DELETE_FAILED" });
  }
}, { exclusive: true }));

router.delete("/api/photos/:name", requireAuthenticatedUser, withAccountOperation(async (req, res) => {
  try {
    const result = await deletePhotosForUser(req.user.id, [req.params.name]);
    if (result.missing.length) return res.status(404).json({ error: "PHOTO_NOT_FOUND" });
    if (result.failed.length) {
      const code = result.failed[0].code;
      return res.status(["DOCUMENT_BUSY", "DOCUMENT_PAGE_IN_GROUP", "UPLOAD_BATCH_ACTIVE"].includes(code) ? 409 : 500).json({ error: code });
    }
    return res.json(result);
  } catch (error) {
    console.error("Delete photo error:", { code: error.code || "PHOTO_DELETE_FAILED" });
    return res.status(error.status || 500).json({ error: error.status ? error.code : "PHOTO_DELETE_FAILED" });
  }
}, { exclusive: true }));

router.get("/api/photos-metadata", requireAuthenticatedUser, async (req, res) => {
  try {
    const photos = await listPhotosByUser(req.user.id);
    res.json(photos.map(mapPhotoInfo));
  } catch (error) {
    console.error("Photos metadata error:", error);
    res.status(500).json({ error: "PHOTOS_METADATA_FAILED" });
  }
});

router.get("/api/photos/:id/file", requireAuthenticatedUser, async (req, res) => {
  try {
    const photo = await findPhotoByFilenameAndUser(req.params.id, req.user.id);

    if (!photo || !fs.existsSync(photo.storage_path)) {
      return res.status(404).json({ error: "Photo not found" });
    }

    res.sendFile(photo.storage_path);
  } catch (error) {
    console.error("Get photo by id file error:", error);
    res.status(500).json({ error: "PHOTO_FILE_FAILED" });
  }
});

router.get("/api/photos/:id/info", requireAuthenticatedUser, async (req, res) => {
  try {
    const photo = await findPhotoByFilenameAndUser(req.params.id, req.user.id);

    if (!photo) {
      return res.status(404).json({ error: "Photo not found" });
    }

    const restored = await withRecoveredDocumentStructure(photo);
    res.json(mapPhotoInfo(await withDocumentFormulas(restored)));
  } catch (error) {
    console.error("Photo info error:", error);
    res.status(500).json({ error: "PHOTO_INFO_FAILED" });
  }
});

async function photoFormulas(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const photo = await findPhotoByFilenameAndUser(req.params.id, req.user.id);
  if (!photo) return res.status(404).json({ error: "PHOTO_NOT_FOUND" });
  const formulas = req.method === "POST"
    ? await startDocumentFormulas(photo, { manual: true }) : await readFormulaState(photo);
  if (!formulas && req.method === "POST") return res.status(409).json({ error: "FORMULA_SOURCE_UNAVAILABLE" });
  return res.json({ formulas });
}
router.get("/api/photos/:id/formulas", requireAuthenticatedUser, photoFormulas);
router.post("/api/photos/:id/formulas", requireAuthenticatedUser, withAccountOperation(photoFormulas));

router.get("/api/photos/:id/tables", requireAuthenticatedUser, async (req, res) => {
  const photo = await findPhotoByFilenameAndUser(req.params.id, req.user.id);
  if (!photo) return res.status(404).json({ error: "PHOTO_NOT_FOUND" });
  return res.json(mapPhotoInfo(photo, { includeTableContent: true }));
});

router.post("/api/photos/:id/tables", requireAuthenticatedUser, withAccountOperation(async (req, res) => {
  const automatic = req.body?.automatic === true;
  const photo = await findPhotoByFilenameAndUser(req.params.id, req.user.id);
  if (!photo) return res.status(404).json({ error: "PHOTO_NOT_FOUND" });
  if (photo.table_status === "ready") return res.json(mapPhotoInfo(photo, { includeTableContent: true }));
  if (photo.status !== "processed") return res.status(409).json({
    error: "TABLE_DOCUMENT_NOT_READY", info: mapPhotoInfo(photo)
  });
  if (!isTableSuspected(photo)) {
    return res.status(409).json({ error: "TABLE_NOT_DETECTED" });
  }
  const client = await getPool().connect();
  let locked = false;
  let userLocked = false;
  try {
    const userLock = await client.query(
      "select pg_try_advisory_lock($1::int, hashtext($2)) as locked", [763655, String(req.user.id)]
    );
    userLocked = Boolean(userLock.rows[0]?.locked);
    if (!userLocked) return res.status(409).json({ error: "TABLE_BUSY" });
    const userResult = await client.query(
      `select processing_quota, processing_used, gift_processing_quota, gift_processing_used,
        table_trial_used_at, table_trial_successes from users where id = $1`, [req.user.id]
    );
    const user = userResult.rows[0];
    const tableAccess = getTableAccess(user);
    if (!user || !tableAccess.allowed) {
      return res.status(403).json({ error: "TABLE_PACKAGE_REQUIRED" });
    }
    const lock = await client.query(
      "select pg_try_advisory_lock($1::int, hashtext($2)) as locked", [763654, String(photo.id)]
    );
    locked = Boolean(lock.rows[0]?.locked);
    if (!locked) return res.status(409).json({ error: "TABLE_BUSY" });
    const current = await findPhotoByFilenameAndUser(req.params.id, req.user.id);
    if (!current) return res.status(404).json({ error: "PHOTO_NOT_FOUND" });
    if (current.table_status === "ready") return res.json(mapPhotoInfo(current, { includeTableContent: true }));
    if (current.status !== "processed") return res.status(409).json({
      error: "TABLE_DOCUMENT_NOT_READY", info: mapPhotoInfo(current)
    });
    if (automatic && (current.table_status !== "not_started" || Number(current.table_attempts) !== 0)) {
      return res.status(409).json({ error: "TABLE_AUTO_ALREADY_ATTEMPTED" });
    }
    const policy = tableFailurePolicy(current.table_status, current.table_error_code, current.table_processing_context);
    if (policy.kind && !policy.retryable) return res.status(409).json({
      error: "TABLE_RETRY_NOT_USEFUL", info: mapPhotoInfo(current)
    });
    if (new Date(current.table_retry_after).getTime() > Date.now()) return res.status(429).json({
      error: "TABLE_RETRY_LATER", info: mapPhotoInfo(current)
    });
    const attempt = await reserveTableAttempt(current.id, req.user.id, client.query.bind(client));
    if (!attempt) return res.status(409).json({ error: "TABLE_ATTEMPT_LIMIT", info: mapPhotoInfo(current) });
    const started = Date.now();
    let result;
    try { result = await withDocumentProviderRequests(current, {}, () => extractDocumentTables(current)); }
    catch { result = { status: "error", code: "TABLE_PROCESSING_FAILED" }; }
    if (result.modelStartedAt) {
      try {
        const events = result.modelAttempts || [{ startedAt:result.modelStartedAt,
          outcome:result.status === "ready" ? "success" : result.code === "TABLE_TIMEOUT" ? "timeout" : "error",
          durationMs:result.modelDurationMs }];
        for (const event of events) {
        await query(
          `insert into llm_attempt_events
            (started_at, audience, pipeline, provider, trigger, input_kind, outcome, duration_ms)
           values ($1, 'paid', 'standard', 'timeweb', 'tables', 'image', $2, $3)`,
          [event.startedAt,event.outcome,event.durationMs]
        );
        }
      } catch (error) {
        console.error("[table-metrics] write failed", { code: error?.code || "UNKNOWN" });
      }
    }
    await client.query("BEGIN");
    let updated;
    try {
      updated = await updatePhotoTables(current.id, req.user.id, result, client.query.bind(client));
      await finishTableAttempt(attempt.id, updated ? result : { status: "error", code: "TABLE_RESULT_SAVE_FAILED" }, Date.now() - started, client.query.bind(client));
      if (!updated) {
        await client.query("COMMIT");
        return res.status(404).json({ error: "PHOTO_NOT_FOUND" });
      }
      if (!tableAccess.packageAvailable && result.status === "ready") {
        await client.query(
          `update users set table_trial_successes = $2, table_trial_used_at = coalesce(table_trial_used_at, now())
            where id = $1`,
          [req.user.id, tableAccess.trialUsed + 1]
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      try { await finishTableAttempt(attempt.id, { status: "error", code: "TABLE_RESULT_SAVE_FAILED" }, Date.now() - started); }
      catch { console.error("[table-attempt] result write failed"); }
      throw error;
    }
    return res.json(mapPhotoInfo(updated, { includeTableContent: true }));
  } finally {
    let discarded = false;
    if (locked) {
      try { await client.query("select pg_advisory_unlock($1::int, hashtext($2))", [763654, String(photo.id)]); }
      catch { client.release(true); discarded = true; }
    }
    if (userLocked && !discarded) {
      try { await client.query("select pg_advisory_unlock($1::int, hashtext($2))", [763655, String(req.user.id)]); }
      catch { client.release(true); discarded = true; }
    }
    if (!discarded) client.release();
  }
}));

router.patch("/api/photos/:id/corrections/:correctionId", requireAuthenticatedUser, withAccountOperation(async (req, res) => {
  try {
    if (typeof req.body?.applied !== "boolean") {
      return res.status(400).json({ error: "INVALID_CORRECTION_STATE" });
    }

    const photo = await findPhotoByFilenameAndUser(req.params.id, req.user.id);

    if (!photo) {
      return res.status(404).json({ error: "Photo not found" });
    }

    const updatedPhoto = await updatePhotoCorrectionState(
      photo.id,
      req.params.correctionId,
      req.body.applied
    );

    if (!updatedPhoto) {
      return res.status(404).json({ error: "Correction not found" });
    }

    return res.json(mapPhotoInfo(updatedPhoto));
  } catch (error) {
    console.error("Photo correction update error:", error);
    return res.status(500).json({ error: "PHOTO_CORRECTION_UPDATE_FAILED" });
  }
}));

router.post("/api/photos/:id/process", requireAuthenticatedUser, withAccountOperation(async (req, res) => {
  const timer = createRequestTimer("photo-process");
  // Read access after acquiring the exclusive account lock: another tab may
  // have spent the last credit since this request's session was deserialized.
  const currentUser = await findUserById(req.user.id);
  if (!currentUser) return res.status(401).json({ error: "UNAUTHORIZED" });
  req.user = mapUserForSession(currentUser);
  const photo = await findPhotoByFilenameAndUser(req.params.id, req.user.id);

  if (!photo) {
    timer.log("photo_not_found", {
      filename: req.params.id
    });
    return res.status(404).json({ error: "Photo not found" });
  }

  timer.log("photo_loaded", {
    filename: photo.filename,
    status: photo.status,
    sizeBytes: photo.size_bytes
  });

  if (photo.status === "processing" || photo.table_status === "processing")
    return res.status(409).json({ error: "DOCUMENT_BUSY" });
  const review = await query("select 1 from recognition_improvement_requests where photo_id=$1 and status='in_review' limit 1", [photo.id]);
  if (review.rowCount) return res.status(409).json({ error: "DOCUMENT_BUSY" });

  const alreadyProcessed = photo.status === "processed";

  if (alreadyProcessed) {
    timer.log("already_processed");
    return res.json({
      status: photo.status,
      title: photo.title || "",
      displayTitle: photo.display_title || photo.title || "Запись",
      summary: photo.summary || "",
      category: photo.category || "",
      section: photo.section || "",
      topic: photo.topic || "",
      tags: Array.isArray(photo.tags) ? photo.tags : [],
      cleanText: photo.clean_text || "",
      textQuality: photo.text_quality || "",
      notes: photo.ai_notes || ""
    });
  }

  const access = getUserProductAccess(currentUser, Number(currentUser.records_processed_total || 0));
  if (!access.unlimitedAccess && !access.extendedAccessActive && access.totalRemaining <= 0)
    return res.status(403).json({ error: "USER_RECORD_LIMIT_REACHED", access });
  const pipeline = getProcessingPipelineForUser(req.user);
  const guardError = getProcessingGuardError(req.user, pipeline);

  if (guardError) {
    timer.log("guard_rejected", {
      error: guardError
    });
    return res.status(403).json({
      status: "error",
      error: guardError
    });
  }

  const retryStoredEnrichment = canRetryStoredEnrichment(photo);
  const measurement = measureDocumentProviderRequests(photo, { initial: !retryStoredEnrichment });
  try {
    await updatePhotoStatus(photo.id, "processing", null);
    const imagePath = photo.storage_path;

    if (canProcessImageWithPipeline(pipeline)) {
      timer.log("image_ai_started", {
        pipeline: pipeline.pipeline,
        provider: pipeline.aiProvider
      });

      let aiResult = await processImageWithPipeline(imagePath, pipeline, {
        trigger: retryStoredEnrichment ? "retry" : "upload"
      });
      await measurement.flush();

      timer.log("image_ai_finished", {
        pipeline: pipeline.pipeline,
        provider: pipeline.aiProvider
      });

      if (aiResult.error) {
        console.error("AI IMAGE ERROR:", aiResult.error);
        await updatePhotoProcessingResult(photo.id, {
          status: "error",
          ocrText: "",
          errorMessage: aiResult.error,
          processedAt: new Date()
        });

        timer.log("response_ai_error", {
          error: aiResult.error
        });

        return res.json({
          status: "error",
          error: aiResult.error
        });
      }

      const text = aiResult.ocrText || aiResult.cleanText || "";
      aiResult = shortNumericResult(text) || aiResult;

      if (text.trim().length < 10 && aiResult.textQuality === "no_meaningful_text") {
        await updatePhotoProcessingResult(photo.id, {
          status: "no_text",
          ocrText: text,
          errorMessage: null,
          processedAt: new Date()
        });

        timer.log("response_no_text", {
          textLength: text.trim().length
        });

        return res.json({ message: "No text detected", status: "no_text" });
      }

      const updatedPhoto = await updatePhotoProcessingResultAndRecordSuccess({
        id: photo.id,
        userId: req.user.id,
        updates: {
          status: "processed",
          ocrText: text,
          title: aiResult.title,
          summary: aiResult.summary,
          category: aiResult.category,
          section: aiResult.section,
          topic: aiResult.topic,
          tags: aiResult.tags,
          cleanText: aiResult.cleanText,
          formattedContent: aiResult.formattedContent,
          hasTable: aiResult.hasTable,
          hasFormulas: aiResult.hasFormulas,
          hasRecognitionErrors: aiResult.hasRecognitionErrors,
          corrections: aiResult.corrections,
          textQuality: aiResult.textQuality,
          aiNotes: aiResult.notes,
          errorMessage: null,
          processedAt: new Date()
        }
      });

      timer.log("response_processed", {
        textLength: text.trim().length
      });

      return res.json({
        status: updatedPhoto.status,
        title: updatedPhoto.title,
        displayTitle: updatedPhoto.display_title || updatedPhoto.title || "Запись",
        summary: updatedPhoto.summary,
        category: updatedPhoto.category || "",
        section: updatedPhoto.section || "",
        topic: updatedPhoto.topic || "",
        tags: Array.isArray(updatedPhoto.tags) ? updatedPhoto.tags : [],
        cleanText: updatedPhoto.clean_text || "",
        textQuality: updatedPhoto.text_quality || "",
        notes: updatedPhoto.ai_notes || ""
      });
    }

    let text = photo.ocr_text || "";
    let ocrLayout = null;

    if (retryStoredEnrichment) {
      ocrLayout = await loadRequisiteOcrLayout({ ...photo, storage_path: imagePath });
      timer.log("ocr_reused", {
        textLength: text.trim().length
      });
    } else {
      timer.log("ocr_started", {
        pipeline: pipeline.pipeline,
        provider: pipeline.ocrProvider,
        languageCodes: pipeline.ocrLanguageCodes,
        model: pipeline.ocrModel || null
      });

      const ocrResult = await measurement.run(() =>
        recognizeAndCacheOcr({ ...photo, storage_path: imagePath }, pipeline));

      timer.log("ocr_finished", {
        pipeline: pipeline.pipeline,
        provider: pipeline.ocrProvider
      });

      if (ocrResult.error) {
        await measurement.flush();
        console.error("OCR ERROR:", ocrResult.error);
        await updatePhotoStatus(photo.id, "error", ocrResult.error);
        timer.log("response_ocr_error", {
          error: ocrResult.error
        });

        return res.json({
          status: "error",
          error: ocrResult.error
        });
      }

      text = ocrResult.text || "";
      ocrLayout = ocrResult.layout || null;
    }

    const sourceImage = { path: imagePath, mimeType: photo.mime_type };
    const ruledTable = await detectVerifiedSkewedTable(imagePath, ocrLayout);
    const [codeReview, documentLinks] = await measurement.run(() => Promise.all([
      ruledTable ? null : photo.code_review || reviewDocumentCodes(ocrLayout, sourceImage),
      photo.document_links || reviewDocumentLinks(ocrLayout, sourceImage)
    ]));
    const formulas = !codeReview?.codeOnly && ocrLayout
      && await startDocumentFormulas({ ...photo, storage_path: imagePath }, { layout: ocrLayout, excelTableOnly: Boolean(ruledTable) })
      .catch(() => { console.error("FORMULA_START_FAILED"); return null; });
    const numericResult = shortNumericResult(text);
    if (text.trim().length < 10 && !ruledTable && !numericResult && !codeReview && !formulas && !documentLinks) {
      await measurement.flush();
      await updatePhotoProcessingResult(photo.id, {
        status: "no_text",
        ocrText: text,
        errorMessage: null,
        processedAt: new Date()
      });

      timer.log("response_no_text", {
        textLength: text.trim().length
      });

      return res.json({ message: "No text detected", status: "no_text" });
    }

    timer.log("ai_started", {
      pipeline: pipeline.pipeline,
      provider: pipeline.aiProvider,
      textLength: text.trim().length
    });

    const aiResult = codeReview?.codeOnly ? codeOnlyProcessingResult(text, codeReview) : numericResult
      || await measurement.run(() => enrichWithVerifiedOcrLayout(text, pipeline, {
        trigger: retryStoredEnrichment ? "retry" : "upload", layout: ocrLayout, sourceImage
      }));
    await measurement.flush();

    timer.log("ai_finished", {
      pipeline: pipeline.pipeline,
      provider: pipeline.aiProvider
    });

    if (aiResult.error) {
      console.error("AI ERROR:", aiResult.error);
      const recognizedPhoto = await updatePhotoProcessingResult(
        photo.id,
        { ...buildRecognizedResult(text, aiResult.error), codeReview, documentLinks }
      );

      timer.log("response_ai_error", {
        error: aiResult.error,
        errorCode: aiResult.errorCode || null,
        retryable: Boolean(aiResult.retryable),
        attempts: aiResult.attempts || 1
      });

      return res.json({
        status: recognizedPhoto.status,
        cleanText: recognizedPhoto.clean_text || text,
        documentLinks: recognizedPhoto.document_links || null,
        notes: recognizedPhoto.ai_notes || "",
        retryable: true
      });
    }

    const updatedPhoto = await updatePhotoProcessingResultAndRecordSuccess({
      id: photo.id,
      userId: req.user.id,
      updates: {
        status: "processed",
        ocrText: text,
        codeReview,
        documentLinks,
        title: aiResult.title,
        summary: aiResult.summary,
        category: aiResult.category,
        section: aiResult.section,
        topic: aiResult.topic,
        tags: aiResult.tags,
        cleanText: aiResult.cleanText,
        formattedContent: aiResult.formattedContent,
        hasTable: Boolean(ruledTable || aiResult.hasTable),
        hasFormulas: Boolean(formulas || !ruledTable && aiResult.hasFormulas),
        hasRecognitionErrors: aiResult.hasRecognitionErrors,
        corrections: aiResult.corrections,
        textQuality: aiResult.textQuality,
        aiNotes: aiResult.notes,
        errorMessage: null,
        processedAt: new Date()
      }
    });

    timer.log("response_processed", {
      textLength: text.trim().length
    });

    return res.json({
      status: updatedPhoto.status,
      autoRestoreTable: !codeReview?.codeOnly && photo.status === "uploaded" && getTableAccess(currentUser).allowed
        && Boolean(ocrLayout?.textAnnotations?.length > 1 && isTableSuspected(updatedPhoto, ocrLayout)),
      documentLinks: updatedPhoto.document_links || null,
      title: updatedPhoto.title,
      displayTitle: updatedPhoto.display_title || updatedPhoto.title || "Запись",
      summary: updatedPhoto.summary,
      category: updatedPhoto.category || "",
      section: updatedPhoto.section || "",
      topic: updatedPhoto.topic || "",
      tags: Array.isArray(updatedPhoto.tags) ? updatedPhoto.tags : [],
      cleanText: updatedPhoto.clean_text || "",
      textQuality: updatedPhoto.text_quality || "",
      notes: updatedPhoto.ai_notes || ""
    });
  } catch (err) {
    await measurement.flush();
    console.error("PROCESS ERROR:", err);

    let errorMessage = "Processing failed";

    if (err.code === "insufficient_quota") {
      errorMessage = "AI quota exceeded";
    }

    if (err.status === 429) {
      errorMessage = "Too many requests or quota exceeded";
    }

    await updatePhotoStatus(photo.id, "error", errorMessage);

    timer.log("response_failed", {
      error: errorMessage
    });

    res.status(200).json({
      id: photo.filename,
      status: "error",
      error: errorMessage
    });
  }
}, { exclusive: true }));

export default router;
