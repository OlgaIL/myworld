import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { buildGoogleOcrLayout } from "../utils/ocrLayout.js";
import { detectDocumentLinks } from "../utils/documentLinkDetection.js";
import { reviewDocumentLinks } from "../services/documentLinkService.js";
import { mapGuestDocumentInfo } from "../utils/guest.js";
import { mapPhotoInfo } from "../utils/photos.js";
import { mapDocument } from "../services/documentService.js";
import { mapOcrReviewResult } from "../services/ocrReviewService.js";

const expected = "https://example.com/Ab_(X)?q=A%2Fb&x=1+2#Part_2";
const long = "https://example.com/Long-Path?a=1&b=2#Top";
const accents = "https://пример.рф/Ёж?метка=%D0%90#Раздел";
const image = await sharp({ create: { width: 800, height: 190, channels: 3, background: "#fff" } }).png().toBuffer();
const file = { path: "synthetic.png" };
const readImage = async () => image;

function layoutFor(lines, positions = {}) {
  const rawText = lines.join("\n");
  const words = lines.flatMap((line, row) => [...line.matchAll(/\S+/gu)].map(match => {
    const [description] = match;
    const left = (positions[row]?.left ?? 20) + match.index * 8;
    const top = positions[row]?.top ?? 15 + row * 22;
    const right = left + description.length * 8;
    return { description, boundingPoly: { vertices: [
      { x: left, y: top }, { x: right, y: top }, { x: right, y: top + 15 }, { x: left, y: top + 15 }
    ] } };
  }));
  return buildGoogleOcrLayout({
    textAnnotations: [{ description: rawText }, ...words],
    fullTextAnnotation: { pages: [{ width: 800, height: 190 }] }
  }, image, rawText);
}

const values = layout => detectDocumentLinks(layout)?.links.map(link => link.text);

test("literal URLs retain escapes, parameters, hash, case and Unicode", () => {
  assert.deepEqual(values(layoutFor([`(${expected}).`, accents])), [expected, accents]);
  assert.deepEqual(values(layoutFor(["https://example.com/Ab?x=5!", "Следующий абзац"])),
    ["https://example.com/Ab?x=5!"]);
  assert.deepEqual(values(layoutFor(["После https://example.com/Ab. Далее текст"])), ["https://example.com/Ab"]);
  assert.deepEqual(values(layoutFor(["www.example.com/Ab first@example.net отчет.pdf"])), ["www.example.com/Ab"]);
  assert.deepEqual(values(layoutFor(["https://example.com/A https://example.org/B"])),
    ["https://example.com/A", "https://example.org/B"]);
});

test("coordinates distinguish nearby continuation, another address and another column", () => {
  const head = "https://example.com/Long-";
  const lines = [head, "Path?a=1&b=2#Top"];
  assert.deepEqual(values(layoutFor(lines)), [long]);
  assert.deepEqual(values(layoutFor(lines, { 1: { left: 330 } })), [head]);
  assert.deepEqual(values(layoutFor(lines, { 1: { top: 100 } })), [head]);
  assert.deepEqual(values(layoutFor([head, "https://example.org/B"])), [head, "https://example.org/B"]);
  assert.deepEqual(values(layoutFor(["https://example.com/Ab Далее текст"])), ["https://example.com/Ab"]);
  assert.deepEqual(values(layoutFor(["https://example.com/Ab", "#Part_2"])), ["https://example.com/Ab#Part_2"]);
});

test("ordinary pages avoid image reads and mismatched coordinates avoid model requests", async () => {
  const unexpected = () => assert.fail("unexpected call");
  assert.equal(await reviewDocumentLinks(layoutFor(["Обычное фото."]), file, {
    readImage: unexpected, request: unexpected
  }), null);
  assert.equal(await reviewDocumentLinks(layoutFor([expected]), file, {
    readImage: async () => Buffer.from("another image"), request: unexpected
  }), null);
  const result = await reviewDocumentLinks(layoutFor([expected]), file, { readImage, request: unexpected });
  assert.equal(result.items[0].status, "ready");
  assert.equal(result.items[0].text, expected);
});

test("text mode validates the wrap without sending an image, image mode checks the glyphs", async t => {
  const wrapped = layoutFor(["Ссылка ниже", "https://example.com/Long-", "Path?a=1&b=2#Top", "Конец"]);
  const ambiguous = layoutFor(["Перед адресом", "https://example.com/O0Il1", "После адреса"]);
  const corrected = "https://example.com/O0II1";
  const reports = [];
  for (const [mode, artifact, truth] of [["ocr", wrapped, long], ["text", wrapped, long],
    ["ocr", ambiguous, corrected], ["text", ambiguous, corrected], ["image", ambiguous, corrected]]) {
    const result = await reviewDocumentLinks(artifact, file, {
      mode, readImage, report: result => reports.push({ ...result, exact: result.text === truth }),
      request: async ({ evidence, image: crop }) => {
        assert.ok(evidence.lines.length >= 3);
        if (mode === "text") {
          assert.equal(crop, undefined);
          return { text: evidence.candidate, uncertain: artifact === ambiguous };
        }
        assert.ok(evidence.target.length);
        const { width, height } = await sharp(crop).metadata();
        assert.ok(width < 800 && height < 190);
        return { text: corrected, uncertain: false };
      }
    });
    const [item] = result.items;
    if (artifact === wrapped) {
      assert.equal(item.text, truth);
      assert.equal(item.status, mode === "text" ? "ready" : "review");
    } else {
      assert.equal(item.status, "review");
      assert.ok(item.marks.length > 0);
      assert.equal(item.text, mode === "image" ? truth : "https://example.com/O0Il1");
    }
  }
  for (const { mode, input, exact, durationMs } of reports) {
    t.diagnostic(`${mode}/${input}: ${exact ? "exact" : "OCR glyph differs"}, ${durationMs} ms (model stub)`);
  }
});

test("failed readback leaves the candidate usable and ambiguous text cannot invent characters", async () => {
  const layout = layoutFor(["https://example.com/O0Il1"]);
  const failure = await reviewDocumentLinks(layout, file, { readImage,
    request: async () => { throw new Error("model failed"); } });
  assert.equal(failure.items[0].status, "unavailable");
  assert.equal(failure.items[0].text, "https://example.com/O0Il1");
  const mismatch = await reviewDocumentLinks(layout, file, { mode: "text", readImage,
    request: async () => ({ text: "https://example.net/different", uncertain: false }) });
  assert.equal(mismatch.items[0].text, failure.items[0].text);
  assert.equal(mismatch.items[0].status, "review");
});

test("cabinet list, archive detail, guest result and admin audience use the same per-photo result", () => {
  const documentLinks = { items: [{ text: expected, status: "ready", marks: [] }], durationMs: 1 };
  const row = { id: 1, filename: "synthetic.jpg", status: "recognized", ocr_text: expected,
    document_links: documentLinks };
  assert.equal(mapPhotoInfo(row).documentLinks, documentLinks);
  assert.equal(mapGuestDocumentInfo(row).documentLinks, documentLinks);
  assert.equal(mapDocument({ id: 2, pages: [{ ...row, position: 0 }] }, { detail: true }).pages[0].documentLinks, documentLinks);
  for (const audience of ["guest", "free", "paid"]) {
    const info = mapOcrReviewResult("url", expected, { documentLinks, error: "AI unavailable" }, "recognized", audience);
    assert.equal(info.documentLinks, documentLinks);
    assert.equal(info.text, expected);
  }
});
