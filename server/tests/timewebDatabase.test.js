import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import http from "node:http";
import pg from "pg";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const databaseUrl = process.env.TIMEWEB_TEST_DATABASE_URL;

test("local stub providers: count requests and retries per document without counting reads", { skip: !databaseUrl }, async t => {
  const url = new URL(databaseUrl);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname), "localhost DB only");
  assert.ok(["postgresql:", "postgres:"].includes(url.protocol));
  const schema = `timeweb_synthetic_${Date.now()}_${process.pid}`;
  assert.match(schema, /^timeweb_synthetic_\d+_\d+$/);
  const client = new pg.Client({ connectionString: databaseUrl, ssl: false });
  await client.connect();
  let appServer, gateway, closeDatabaseConnection, closeAccountOperationLocks, closeGuestStorageLocks, syntheticImage;
  try {
    await client.query(`create schema ${schema}`);
    await client.query(`set search_path to ${schema}`);
    const dir = new URL("../db/migrations/", import.meta.url);
    for (const name of (await fs.readdir(dir)).filter((name) => name.endsWith(".sql")).sort()) {
      if (name === "036_timeweb_llm_provider.sql") {
        await client.query("insert into llm_attempt_events (started_at,audience,pipeline,provider,trigger,input_kind,outcome,duration_ms) values (now(),'guest','standard','yandex','upload','text','success',1)");
      }
      if (name === "056_document_provider_requests.sql") {
        await client.query(`with session as (
          insert into guest_sessions (session_token) values ('pre-migration-session') returning id
        )
        insert into guest_documents (guest_session_id, filename, storage_path, status, ocr_text, expires_at)
        select id, 'existing-guest.png', 'synthetic', 'processed', 'Сохранённый текст', now() + interval '1 day' from session`);
        await client.query("create view synthetic_guest_projection as select status, ocr_text from guest_documents_visible");
        const statsBefore = (await client.query("select count(*)::int as events from guest_activity_events")).rows;
        await client.query(await fs.readFile(new URL(name, dir), "utf8"));
        assert.deepEqual((await client.query("select * from synthetic_guest_projection")).rows,
          [{ status: "processed", ocr_text: "Сохранённый текст" }]);
        const { rows: [existing] } = await client.query("select provider_requests_id from guest_documents_visible");
        assert.match(existing.provider_requests_id, /^[0-9a-f-]{36}$/u);
        assert.deepEqual((await client.query("select count(*)::int as events from guest_activity_events")).rows, statsBefore);
      } else {
        await client.query(await fs.readFile(new URL(name, dir), "utf8"));
      }
    }
    assert.equal((await client.query("select provider from llm_attempt_events")).rows[0].provider, "yandex");
    await assert.rejects(client.query("insert into llm_attempt_events (started_at,audience,pipeline,provider,trigger,input_kind,outcome,duration_ms) values (now(),'guest','standard','invalid','upload','text','success',1)"), { code: "23514" });
    let succeed = false, gatewayCalls = 0;
    gateway = http.createServer(async (req, res) => {
      for await (const _chunk of req) { /* consume synthetic request */ }
      gatewayCalls++;
      res.setHeader("Content-Type", "application/json");
      const content = succeed ? JSON.stringify({ title: "Учебная запись", summary: "План", category: "Другое", section: "Другое", topic: "Учеба", tags: [],
        formattedContent: { blocks: [{ type: "paragraph", text: "Синтетический учебный план." }] },
        hasTable: false, hasFormulas: false, hasRecognitionErrors: false, textQuality: "good", corrections: [], notes: "" }) : "{}";
      res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: "stop" }] }));
    });
    await new Promise((resolve) => gateway.listen(0, "127.0.0.1", resolve));
    url.searchParams.set("options", `-csearch_path=${schema}`);
    process.env.DATABASE_URL = url.href;
    Object.assign(process.env, { PROCESSING_MODE_OVERRIDE: "standard", PROCESSING_STANDARD_AI_PROVIDER: "timeweb",
      PROCESSING_FREE_AI_PROVIDER: "timeweb", PROCESSING_PAID_AI_PROVIDER: "timeweb",
      PROCESSING_GUEST_AI_PROVIDER: "timeweb", PROCESSING_GUEST_OCR_PROVIDER: "google", GUEST_DOCUMENT_LIMIT: "5",
      PROCESSING_STANDARD_OCR_PROVIDER: "google", PROCESSING_FREE_OCR_PROVIDER: "google",
      PROCESSING_ALLOWLIST_EMAILS: "", PROCESSING_ENABLED: "true", GOOGLE_OCR_ENABLED: "true",
      TIMEWEB_AI_ENABLED: "true", TIMEWEB_API_KEY: "synthetic-only", TIMEWEB_MODEL: "openai/gpt-4.1-mini",
      TIMEWEB_BASE_URL: `http://127.0.0.1:${gateway.address().port}/v1` });
    const user = (await client.query("insert into users (google_id,email,display_name) values ('synthetic','synthetic@example.test','Synthetic') returning *")).rows[0];
    const other = (await client.query("insert into users (google_id,email,display_name) values ('other','other@example.test','Other') returning *")).rows[0];
    Object.assign(process.env, { ADMIN_ENABLED: "true", ADMIN_LOGIN: "synthetic", ADMIN_PASSWORD: "synthetic",
      DOCUMENT_PROVIDER_REQUESTS_ADMIN_USER_ID: user.id, TIMEWEB_WORKSHEET_VISION_ENABLED: "false" });
    const express = (await import("express")).default;
    const db = await import("../db/index.js");
    closeDatabaseConnection = db.closeDatabaseConnection;
    closeAccountOperationLocks = (await import("../services/accountOperationLocks.js")).closeAccountOperationLocks;
    closeGuestStorageLocks = (await import("../services/guestStorageLocks.js")).closeGuestStorageLocks;
    const { AI_CATEGORIES, AI_SECTIONS, AI_TEXT_QUALITY_VALUES } = await import("../services/aiPrompt.js");
    // The synthetic success uses actual allowed enum values, never a model-specific contract.
    gateway.removeAllListeners("request");
    const kinds = [];
    gateway.on("request", async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const request = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      gatewayCalls++;
      res.setHeader("Content-Type", "application/json");
      const system = request.messages[0].content;
      const kind = system.startsWith("Найди ровно один адрес") ? "link"
        : system.startsWith("Transcribe formulas") ? "formula"
        : /notCode/.test(system) ? "code" : "formatting";
      kinds.push(kind);
      const content = kind === "link" ? { text: "https://example.com/Long-Path?a=1&b=2#Top", uncertain:
        !request.messages[1].content.some(part => part.type === "image_url") }
        : kind === "formula" ? { formulas: [] }
        : kind === "code" ? { lines: ["AB28-FK78"], uncertain: [] }
        : succeed ? {
        title: "План", summary: "Учеба", category: AI_CATEGORIES[0], section: AI_SECTIONS[0], topic: "План", tags: [],
        formattedContent: { blocks: [{ type: "paragraph", text: "Синтетический учебный план." }] },
        hasTable: false, hasFormulas: false, hasRecognitionErrors: false, textQuality: AI_TEXT_QUALITY_VALUES[0], corrections: [], notes: ""
      } : {};
      res.end(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(content) } }] }));
    });
    const { createPhoto } = await import("../repositories/photosRepository.js");
    const text = "Синтетический исходный текст для повторного оформления.";
    const photo = await createPhoto({ userId: user.id, filename: "synthetic-never-read.jpg", storagePath: "nonexistent-synthetic-file", status: "recognized", ocrText: text, cleanText: text });
    const app = express();
    app.use((req, _res, next) => {
      req.user = req.get("x-test-other") ? other : user;
      req.session = { adminAuthenticated: req.get("x-test-admin") === "yes" };
      next();
    });
    app.use((await import("../routes/photoRoutes.js")).default);
    app.use((await import("../routes/guestRoutes.js")).default);
    app.use((await import("../routes/documentRoutes.js")).default);
    app.use((await import("../routes/adminRoutes.js")).default);
    appServer = await new Promise((resolve) => { const server = app.listen(0, "127.0.0.1", () => resolve(server)); });
    const endpoint = `http://127.0.0.1:${appServer.address().port}/api/photos/${photo.filename}/process`;
    const before = (await client.query("select records_processed_total,processing_used from users where id=$1", [user.id])).rows[0];
    const failure = await (await fetch(endpoint, { method: "POST" })).json();
    assert.equal(failure.status, "recognized");
    const stored = (await client.query("select status,ocr_text,error_message from photos where id=$1", [photo.id])).rows[0];
    assert.equal(stored.ocr_text, text);
    assert.equal(stored.status, "recognized");
    assert.match(stored.error_message, /TIMEWEB_INVALID_JSON/);
    assert.deepEqual((await client.query("select records_processed_total,processing_used from users where id=$1", [user.id])).rows[0], before);
    succeed = true;
    const success = await (await fetch(endpoint, { method: "POST" })).json();
    assert.equal(success.status, "processed");
    assert.equal(gatewayCalls, 2); // OCR would fail on the nonexistent file if retried.
    const after = (await client.query("select records_processed_total,processing_used from users where id=$1", [user.id])).rows[0];
    assert.equal(Number(after.records_processed_total), Number(before.records_processed_total) + 1);
    const events = (await client.query("select provider,outcome,trigger from llm_attempt_events where provider='timeweb' order by id")).rows;
    assert.deepEqual(events, [{ provider: "timeweb", outcome: "error", trigger: "retry" }, { provider: "timeweb", outcome: "success", trigger: "retry" }]);
    // Guest retry follows its actual cookie/session route and must charge a slot only once.
    const { createGuestSession } = await import("../repositories/guestSessionsRepository.js");
    const { createGuestDocument, updateGuestDocumentProcessingResult } = await import("../repositories/guestDocumentsRepository.js");
    const { buildRecognizedResult } = await import("../services/partialProcessingService.js");
    const session = await createGuestSession({ sessionToken: "synthetic-timeweb-session" });
    const guest = await createGuestDocument({ guestSessionId: session.id, filename: "synthetic-guest-never-read.jpg", storagePath: "nonexistent-synthetic-guest-file" });
    await updateGuestDocumentProcessingResult(guest.id, buildRecognizedResult(text, "Timeweb: TIMEWEB_TIMEOUT"));
    const guestEndpoint = `http://127.0.0.1:${appServer.address().port}/api/guest/documents/${guest.id}/retry-processing`;
    const guestRequest = { method: "POST", headers: { Cookie: "guest_session_token=synthetic-timeweb-session" } };
    succeed = false;
    const guestFailure = await (await fetch(guestEndpoint, guestRequest)).json();
    assert.equal(guestFailure.document.status, "recognized");
    assert.equal(guestFailure.access.documentsUsed, 0);
    const storedGuest = (await client.query("select status,ocr_text from guest_documents where id=$1", [guest.id])).rows[0];
    assert.equal(storedGuest.ocr_text, text);
    assert.equal(storedGuest.status, "recognized");
    assert.equal(Number((await client.query("select documents_used from guest_sessions where id=$1", [session.id])).rows[0].documents_used), 0);
    succeed = true;
    const guestSuccess = await (await fetch(guestEndpoint, guestRequest)).json();
    assert.equal(guestSuccess.document.status, "processed");
    assert.equal(guestSuccess.access.documentsUsed, 1);
    assert.equal(gatewayCalls, 4); // All retries reuse OCR; nonexistent image paths are never opened.
    const duplicate = await fetch(guestEndpoint, guestRequest);
    assert.equal(duplicate.status, 409);
    assert.equal(gatewayCalls, 4);
    assert.equal(Number((await client.query("select documents_used from guest_sessions where id=$1", [session.id])).rows[0].documents_used), 1);
    const guestEvents = (await client.query("select provider,outcome,trigger from llm_attempt_events where audience='guest' and provider='timeweb' order by id")).rows;
    assert.deepEqual(guestEvents, events);

    const photoCounts = async id => (await client.query(`select r.google_ocr, r.timeweb_formatting, r.timeweb_followup
      from document_provider_requests r join photos p on p.provider_requests_id = r.source_id where p.id = $1`, [id])).rows[0];
    assert.deepEqual(await photoCounts(photo.id), { google_ocr: 0, timeweb_formatting: 2, timeweb_followup: 0 });
    assert.equal((await client.query("select timeweb_formatting from document_provider_requests where source_id = $1",
      [guest.provider_requests_id])).rows[0].timeweb_formatting, 2);

    const { userUploadsDir } = await import("../config/paths.js");
    const sharp = (await import("sharp")).default;
    const vision = (await import("@google-cloud/vision")).default;
    const lines = ["Скопируйте код.", "Код: AB28-FK73", "Затем нажмите «Сохранить».", "Ссылка ниже.",
      "https://example.com/Long-", "Path?a=1&b=2#Top", "2H₂ + O₂ → 2H₂O"];
    const annotations = lines.flatMap((line, row) => [...line.matchAll(/\S+/gu)].map(match => {
      const left = 20 + match.index * 8, top = 15 + row * 22;
      const right = left + match[0].length * 8;
      return { description: match[0], boundingPoly: { vertices: [
        { x: left, y: top }, { x: right, y: top }, { x: right, y: top + 15 }, { x: left, y: top + 15 }
      ] } };
    }));
    let googleCalls = 0, failOcr = false;
    const mock = t.mock.method(vision.ImageAnnotatorClient.prototype, "textDetection", async (_input, options) => {
      googleCalls++;
      assert.equal(options.retry, null);
      return failOcr ? [{ error: { code: 8, message: "Synthetic quota error" } }] : [{
        textAnnotations: [{ description: lines.join("\n") }, ...annotations],
        fullTextAnnotation: { pages: [{ width: 800, height: 190 }] }
      }];
    });
    const imageName = `provider-usage-${randomUUID()}.png`;
    syntheticImage = path.join(userUploadsDir, imageName);
    await fs.mkdir(userUploadsDir, { recursive: true });
    await sharp({ create: { width: 800, height: 190, channels: 3, background: "white" } }).png().toFile(syntheticImage);
    const base = `http://127.0.0.1:${appServer.address().port}`;
    const fresh = await createPhoto({ userId: user.id, filename: imageName, storagePath: syntheticImage,
      mimeType: "image/png", status: "uploaded" });
    const id = (await client.query("select document_id from document_pages where photo_id = $1", [fresh.id])).rows[0].document_id;
    const adminHeaders = { "x-test-admin": "yes" };
    const readFresh = async headers => (await fetch(`${base}/api/documents/${id}`, { headers })).json();
    const processFresh = () => fetch(`${base}/api/photos/${imageName}/process`, { method: "POST" });
    assert.equal((await readFresh(adminHeaders)).providerRequests, null);
    assert.equal((await (await processFresh()).json()).status, "processed");
    for (let check = 0; check < 100; check++) {
      const state = await (await fetch(`${base}/api/photos/${imageName}/formulas`)).json();
      if (state.formulas?.status !== "processing") break;
      await delay(20);
    }
    assert.deepEqual(kinds.slice(4).sort(), ["code", "code", "formatting", "formula", "link", "link"]);
    assert.equal(mock.mock.callCount(), 1);
    const counts = { googleOcr: 1, timewebFormatting: 1, timewebFollowup: 5, partial: false };
    assert.deepEqual((await readFresh(adminHeaders)).providerRequests, counts);
    assert.equal("providerRequests" in await readFresh(), false);
    const otherDoc = await createPhoto({ userId: other.id, filename: "other.jpg", storagePath: "unused", status: "uploaded" });
    const otherId = (await client.query("select document_id from document_pages where photo_id = $1", [otherDoc.id])).rows[0].document_id;
    const otherRead = await fetch(`${base}/api/documents/${otherId}`, { headers: { ...adminHeaders, "x-test-other": "yes" } });
    assert.equal(otherRead.status, 200);
    assert.equal("providerRequests" in await otherRead.json(), false);
    assert.equal((await fetch(`${base}/api/documents/${id}`, {
      headers: { ...adminHeaders, "x-test-other": "yes" }
    })).status, 404);
    const beforeOpen = gatewayCalls;
    assert.deepEqual((await readFresh(adminHeaders)).providerRequests, counts);
    assert.equal((await (await processFresh()).json()).status, "processed");
    assert.equal(gatewayCalls, beforeOpen);
    assert.equal(googleCalls, 1);

    // An unsuccessful OCR on another page is billable and belongs to the same document.
    const second = await createPhoto({ userId: user.id, filename: "other-page.png", storagePath: syntheticImage,
      mimeType: "image/png", status: "uploaded" });
    const secondId = (await client.query("select document_id from document_pages where photo_id = $1", [second.id])).rows[0].document_id;
    const { mergeDocuments } = await import("../services/documentService.js");
    await mergeDocuments(user.id, { operationId: randomUUID(), orderedPageIds: [fresh.id, second.id],
      sources: [id, secondId].map(documentId => ({ documentId, expectedVersion: "1" })) });
    failOcr = true;
    assert.equal((await (await fetch(`${base}/api/photos/other-page.png/process`, { method: "POST" })).json()).status, "error");
    assert.equal(googleCalls, 2);
    assert.deepEqual((await readFresh(adminHeaders)).providerRequests, { ...counts, googleOcr: 2 });
    await createPhoto({ userId: user.id, filename: "failed-document.png", storagePath: syntheticImage,
      mimeType: "image/png", status: "uploaded" });
    assert.equal((await (await fetch(`${base}/api/photos/failed-document.png/process`, { method: "POST" })).json()).status, "error");
    assert.equal(googleCalls, 3);
    assert.equal((await fetch(`${base}/admin-api/llm-attempts`)).status, 401);
    const summary = await (await fetch(`${base}/admin-api/llm-attempts`, { headers: adminHeaders })).json();
    assert.deepEqual(summary.documentProviderRequests, { documents: 2, googleOcr: 1.5, timeweb: 3 });
  } finally {
    for (const server of [appServer, gateway]) if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
    if (closeAccountOperationLocks) await closeAccountOperationLocks();
    if (closeGuestStorageLocks) await closeGuestStorageLocks();
    if (closeDatabaseConnection) await closeDatabaseConnection();
    if (syntheticImage) await fs.rm(syntheticImage, { force: true });
    await client.query(`drop schema if exists ${schema} cascade`);
    await client.end();
  }
});
