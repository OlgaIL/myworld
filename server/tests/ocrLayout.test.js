import assert from "node:assert/strict";
import test from "node:test";
import { buildGoogleOcrLayout, matchesOcrLayout } from "../utils/ocrLayout.js";
import { recognizeAndCacheOcr, loadPhotoOcrLayout, loadRequisiteOcrLayout, loadVerifiedOcrLayout } from "../services/ocrLayoutService.js";
import { extractDocumentTables } from "../services/documentTableService.js";

const image = Buffer.from("synthetic-source-image");
const response = { fullTextAnnotation: { pages: [{ width: 300, height: 200 }] }, textAnnotations: [
  { description: "Original OCR text" }, { description: "Original", boundingPoly: { vertices: [
    {}, { x: 10 }, { x: 10, y: 20 }, { y: 20 }
  ] } }
] };
const layout = buildGoogleOcrLayout(response, image, "Repaired OCR text");

test("guest table discovery reads only owned matching layouts and skips irrelevant images", async () => {
  const document = { id: 7, guest_session_id: 9, storage_path: "synthetic" };
  let imageReads = 0;
  const options = { guest: true, runQuery: async (sql, args) => {
    assert.match(sql, /d\.guest_session_id = \$2/u);
    assert.deepEqual(args, [7, 9]);
    return { rows: [{ artifact: layout }] };
  }, readImage: async () => { imageReads++; return image; } };
  assert.equal(await loadVerifiedOcrLayout(document, { ...options, acceptLayout: () => false }), null);
  assert.equal(imageReads, 0);
  assert.equal(await loadVerifiedOcrLayout(document, { ...options, acceptLayout: () => true }), layout);
  assert.equal(imageReads, 1);
  assert.equal(await loadVerifiedOcrLayout(document, { ...options, readImage: async () => Buffer.from("changed") }), null);
});

test("requisite retry reads only the owned matching cache for account or guest and does not trigger OCR", async () => {
  const env = {LOCAL_REQUISITE_LAYOUT_ENABLED:"true",DATABASE_URL:"postgres://test@localhost/test",NODE_ENV:"test"};
  for (const guest of [false,true]) {
    let reads=0;
    const doc={id:7,user_id:8,guest_session_id:9,storage_path:"synthetic"};
    const options={guest,env,readImage:async()=>image,runQuery:async(sql,values)=>{
      reads++; assert.match(sql,/^select/u); assert.deepEqual(values,[7,guest?9:8]);
      assert.ok(sql.includes(guest?"guest_session_id":"user_id"));return {rows:[{artifact:layout}]};
    }};
    assert.equal(await loadRequisiteOcrLayout(doc,options),layout);assert.equal(reads,1);
    assert.equal(await loadRequisiteOcrLayout(doc,{...options,readImage:async()=>Buffer.from("changed")}),null);
    assert.equal(await loadRequisiteOcrLayout(doc,{...options,runQuery:async()=>({rows:[]})}),null);
    const before=reads;
    assert.equal(await loadRequisiteOcrLayout(doc,{...options,env:{...env,LOCAL_REQUISITE_LAYOUT_ENABLED:"false"}}),null);
    assert.equal(reads,before);
  }
});

test("local heading retry can read its owned verified cache when bank recovery is disabled", async () => {
  const env = { LOCAL_REQUISITE_LAYOUT_ENABLED: "false", REQUISITE_LAYOUT_ENABLED: "false",
    LOCAL_STATEMENT_HEADING_ORDER_ENABLED: "true", DATABASE_URL: "postgres://test@localhost/test", NODE_ENV: "test" };
  for (const guest of [false, true]) {
    let reads = 0;
    const doc = { id: 7, user_id: 8, guest_session_id: 9, storage_path: "synthetic" };
    const options = { guest, env, readImage: async () => image, runQuery: async (sql, values) => {
      reads++; assert.match(sql, /^select/u); assert.deepEqual(values, [7, guest ? 9 : 8]);
      assert.ok(sql.includes(guest ? "guest_session_id" : "user_id")); return { rows: [{ artifact: layout }] };
    } };
    assert.equal(await loadRequisiteOcrLayout(doc, options), layout);
    assert.equal(await loadRequisiteOcrLayout(doc, { ...options, readImage: async () => Buffer.from("changed") }), null);
    const before = reads;
    assert.equal(await loadRequisiteOcrLayout(doc, { ...options, env: { ...env, NODE_ENV: "production" } }), null);
    assert.equal(reads, before);
    assert.equal(await loadRequisiteOcrLayout(doc, { ...options, env: { ...env, NODE_ENV: "production",
      DATABASE_URL: "postgres://test@remote.example/test", STATEMENT_HEADING_ORDER_ENABLED: "true" } }), layout);
  }
});

test("OCR layout keeps raw and repaired text, image identity and zero coordinates", () => {
  assert.equal(layout.rawText, "Original OCR text");
  assert.equal(layout.text, "Repaired OCR text");
  assert.equal(layout.width, 300);
  assert.deepEqual(layout.textAnnotations[1].boundingPoly.vertices[0], { x: 0, y: 0 });
  assert.equal(matchesOcrLayout(layout, image), true);
  assert.equal(matchesOcrLayout(layout, Buffer.from("rotated-or-replaced")), false);
  assert.equal(matchesOcrLayout({ ...layout, version: 2 }, image), false);
  assert.equal(buildGoogleOcrLayout({ error: { code: 8 } }, image, ""), null);
});

test("first OCR is persisted before enrichment, reused after restart, and owner-scoped", async () => {
  let stored, calls = 0;
  const doc = { id: 11, user_id: 22, storage_path: "synthetic" };
  const options = {
    readImage: async () => image,
    recognize: async (_path, _pipeline, opts) => {
      assert.equal(opts.captureLayout, true); calls++;
      return { text: layout.text, layout };
    },
    runQuery: async (sql, values) => {
      assert.deepEqual(values.slice(0, 2), [11, 22]);
      if (sql.startsWith("select")) return { rows: stored ? [{ artifact: stored }] : [] };
      assert.match(sql, /where id = \$1 and user_id = \$2/);
      stored = JSON.parse(values[2]); return { rows: [{ id: 1 }] };
    }
  };
  assert.equal((await recognizeAndCacheOcr(doc, { ocrProvider: "google" }, options)).text, layout.text);
  assert.equal(stored.rawText, layout.rawText); // survives a later text-LLM failure
  assert.equal((await recognizeAndCacheOcr(doc, { ocrProvider: "google" }, options)).reused, true);
  assert.equal(calls, 1);
  const reloaded = await loadPhotoOcrLayout(doc, async (sql, values) => {
    assert.match(sql, /p.user_id = \$2/); assert.deepEqual(values, [11, 22]);
    return { rows: [{ artifact: stored }] };
  });
  assert.deepEqual(reloaded, layout);
});

test("guest layout is persisted under the guest session; failed OCR is never cached", async () => {
  const queries = [];
  const doc = { id: 33, guest_session_id: 44, storage_path: "synthetic" };
  await recognizeAndCacheOcr(doc, { ocrProvider: "google" }, {
    guest: true, readImage: async () => image, recognize: async () => ({ text: layout.text, layout }),
    runQuery: async (sql, values) => { queries.push(sql); assert.deepEqual(values.slice(0, 2), [33, 44]);
      return { rows: sql.startsWith("select") ? [] : [{ id: 1 }] }; }
  });
  assert.match(queries[1], /guest_document_id/);
  assert.match(queries[1], /guest_session_id = \$2/);
  let writes = 0;
  const failed = await recognizeAndCacheOcr(doc, { ocrProvider: "google" }, {
    guest: true, readImage: async () => image, recognize: async () => ({ error: "quota", text: "" }),
    runQuery: async (sql) => { if (!sql.startsWith("select")) writes++; return { rows: [] }; }
  });
  assert.equal(failed.error, "quota"); assert.equal(writes, 0);
});

test("tables without matching saved geometry stop before any model request", async () => {
  let calls = 0;
  const photo = { mime_type: "image/png", storage_path: new URL(import.meta.url).pathname };
  const options = {
    config: { enabled: true, apiKey: "synthetic", model: "synthetic", baseURL: "https://synthetic.invalid/v1", timeoutMs: 1000, maxTokens: 6000 },
    resolveImage: async () => new URL(import.meta.url),
    client: { chat: { completions: { create: async () => { calls++; throw new Error("must not call"); } } } },
    loadLayout: async () => null
  };
  assert.equal((await extractDocumentTables(photo, options)).code, "TABLE_SOURCE_REUPLOAD_REQUIRED");
  assert.equal((await extractDocumentTables(photo, { ...options, layout })).code, "TABLE_SOURCE_CHANGED");
  assert.equal(calls, 0);
});
