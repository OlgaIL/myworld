import { Router } from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createOcrReviewService } from "../services/ocrReviewService.js";
import { TABLE_ATTEMPT_LIMIT } from "../config/tableLimits.js";

export function createOcrReviewRouter({ requireAdmin, service = createOcrReviewService() }) {
  const router = Router();
  const cache = new Map();
  let active = false;
  router.use(requireAdmin, (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  router.get("/cases", async (req, res) => {
    req.session.ocrReviewToken ||= randomBytes(32).toString("hex");
    try { res.json({ ...await service.list(), token: req.session.ocrReviewToken }); }
    catch { res.status(503).json({ error: "OCR_REVIEW_DATASET_UNAVAILABLE" }); }
  });
  router.get("/cases/:id/file", async (req, res) => {
    try { const file = await service.image(req.params.id); res.type(file.mime).sendFile(file.path); }
    catch { res.status(404).json({ error: "CASE_IMAGE_NOT_FOUND" }); }
  });
  router.use((req, res, next) => {
    const expected = Buffer.from(req.session.ocrReviewToken || "");
    const supplied = Buffer.from(String(req.get("X-Ocr-Review-Token") || ""));
    if (!expected.length || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
      return res.status(403).json({ error: "OCR_REVIEW_TOKEN_REQUIRED" });
    }
    if (!/^[\w-]{1,80}$/u.test(String(req.body?.runId || ""))) return res.status(400).json({ error: "INVALID_RUN" });
    next();
  });
  function key(req) { return `${req.session.ocrReviewToken}:${req.body.runId}:${req.params.id}`; }
  async function execute(req, res, operation, suffix = "") {
    const cacheKey = key(req) + suffix;
    for (const [entryKey, entry] of cache) if (Date.now() - entry.createdAt > 30 * 60 * 1000) cache.delete(entryKey);
    if (cache.has(cacheKey)) return res.json(await cache.get(cacheKey).promise);
    if (active) return res.status(409).json({ error: "OCR_REVIEW_BUSY" });
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    active = true;
    const promise = (async () => {
      try { return await operation(); }
      catch { return { info: { status: "error", error: "Обработка не завершена. Повторите этот пример." } }; }
      finally { active = false; }
    })();
    cache.set(cacheKey, { promise, createdAt: Date.now() });
    const result = await promise;
    if (suffix === ":tables" && result.info?.tableStatus !== "ready") cache.delete(cacheKey);
    res.json(result);
  }
  router.post("/cases/:id/process", (req, res) => execute(req, res, () => service.process(req.params.id, req.body.audience)));
  router.post("/cases/:id/formulas", async (req, res) => {
    const processed = cache.get(key(req));
    if (!processed || Date.now() - processed.createdAt > 30 * 60 * 1000) {
      return res.status(409).json({ error: "OCR_REVIEW_RUN_EXPIRED" });
    }
    try {
      const { info } = await processed.promise;
      return res.json({ formulas: service.formulas(req.params.id, info, req.body.start === true) });
    } catch { return res.status(409).json({ error: "OCR_REVIEW_RUN_EXPIRED" }); }
  });
  router.post("/cases/:id/tables", async (req, res) => {
    const processed = cache.get(key(req));
    if (!processed || Date.now() - processed.createdAt > 30 * 60 * 1000) {
      return res.status(409).json({ error: "OCR_REVIEW_RUN_EXPIRED" });
    }
    const result = await processed.promise;
    if (result.pipeline?.audience === "guest") return res.status(403).json({ error: "TABLE_LOGIN_REQUIRED" });
    if (result.info?.status !== "processed") return res.status(409).json({
      error: "TABLE_DOCUMENT_NOT_READY", info: result.info
    });
    if (!result.info.hasTable) return res.status(409).json({ error: "TABLE_NOT_DETECTED" });
    const currentInfo = processed.tableInfo || result.info;
    const count = Number(processed.tableAttempts || 0);
    if (currentInfo.tableStatus === "ready") return res.json({ info: currentInfo });
    if (!cache.has(key(req) + ":tables")) {
      if (currentInfo.tableFailureKind && currentInfo.tableRetryable === false) {
        return res.status(409).json({ error: "TABLE_RETRY_NOT_USEFUL", info: currentInfo });
      }
      if (new Date(currentInfo.tableRetryAfter).getTime() > Date.now()) {
        return res.status(429).json({ error: "TABLE_RETRY_LATER", info: currentInfo });
      }
      if (count >= TABLE_ATTEMPT_LIMIT) return res.status(409).json({ error: "TABLE_ATTEMPT_LIMIT", info: currentInfo });
    }
    return execute(req, res, async () => {
      processed.tableAttempts = count + 1;
      let info;
      try { info = await service.tables(req.params.id, result.info, processed.tableAttempts); }
      catch { info = { ...result.info, tableStatus: "error", tableErrorCode: "TABLE_PROCESSING_FAILED" }; }
      processed.tableInfo = { ...info, tableAttempts: processed.tableAttempts, tableAttemptsLimit: TABLE_ATTEMPT_LIMIT,
        tableAttemptsRemaining: Math.max(0, TABLE_ATTEMPT_LIMIT - processed.tableAttempts) };
      return { info: processed.tableInfo };
    }, ":tables");
  });
  return router;
}
