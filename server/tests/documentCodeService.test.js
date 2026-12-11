import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { reviewDocumentCodes } from "../services/documentCodeService.js";
import { detectCodeRegions } from "../utils/codeDetection.js";
import { buildGoogleOcrLayout } from "../utils/ocrLayout.js";
import { mapGuestDocumentInfo } from "../utils/guest.js";
import { mapPhotoInfo } from "../utils/photos.js";
import { mapDocument } from "../services/documentService.js";
import { mapOcrReviewResult } from "../services/ocrReviewService.js";

const image = await sharp({ create: { width: 400, height: 300, channels: 3, background: "white" } }).png().toBuffer();
const source = { path: "test.png" };
const readImage = async () => image;
const program = ['def show(value):', '    if value == "O0":', '\t\tprint("Il1")',
  "", "    return value"];
const shorts = ["O0lI-1a9", "AB28-FK73", "7I1l0O-G"];

function layoutOf(lines, { positions = lines.map((_, index) => 30 + index * 22), columns = [] } = {}) {
  const raw = lines.join("\n");
  const words = lines.flatMap((line, index) => {
    let x = 30 + (columns[index] ?? line.match(/^\s*/u)[0].replaceAll("\t", "    ").length) * 9;
    return line.trim().split(/\s+/u).filter(Boolean).map(description => {
      const y = positions[index], right = x + description.length * 9;
      const vertices = [{ x, y }, { x: right, y }, { x: right, y: y + 15 }, { x, y: y + 15 }];
      x = right + 9;
      return { description, boundingPoly: { vertices } };
    });
  });
  return buildGoogleOcrLayout({ textAnnotations: [{ description: raw }, ...words] }, image, raw);
}

test("separates program, labelled short codes and suspected isolated candidates from prose", () => {
  assert.equal(detectCodeRegions(layoutOf(program)).regions[0].kind, "program");
  const labelled = detectCodeRegions(layoutOf(["Коды игры:", ...shorts]));
  assert.equal(labelled.codeOnly, true);
  assert.equal(labelled.regions[0].confidence, "high");
  assert.equal(detectCodeRegions(layoutOf(shorts)).regions[0].confidence, "suspected");
  assert.equal(detectCodeRegions(layoutOf(["Позвоните завтра.", "Артикул AB-1234", "Дата: 10.12.2026", "Код: скидка"])), null);
  const links = ["https://example.com/Ab_19?q=A%2Fb&x=1#Part_2", "https://example.org/Docs?id=O0Il1"];
  assert.equal(detectCodeRegions(layoutOf(["Ссылки из инструкции", ...links])), null);
  const programWithUrls = detectCodeRegions(layoutOf(links.map((url, index) => `const url${index} = "${url}";`)));
  assert.equal(programWithUrls.regions[0].kind, "program");
});

test("a verified crop and model disagreeing about glyphs never change the displayed strings", async () => {
  const photo = layoutOf(program);
  const review = await reviewDocumentCodes(photo, source, { readImage, request: async ({ evidence, image: crop }) => {
    assert.equal(crop.input, "crop");
    const sizes = await sharp(crop.bytes).metadata();
    assert.ok(sizes.width < 400 && sizes.height < 300);
    assert.deepEqual(evidence.ocr, program);
    return { lines: program.map(line => line.replace('"O0"', '"00"')), uncertain: [2] };
  } });
  assert.equal(review.codeOnly, true);
  const [block] = review.blocks;
  assert.equal(block.status, "review");
  assert.deepEqual(block.lines.map(line => line.text), program);
  assert.deepEqual(block.lines[1].marks, [17, 18]);
  assert.equal(block.lines[2].uncertain, true);
  assert.equal(block.lines[1].indentUncertain, true);
});

test("Google line geometry recovers visible indentation and missing empty lines", async () => {
  const flat = ['def show(value):', 'if value == "O0":', 'print("Il1")', "return value", "return 0"];
  const photo = layoutOf(flat, { positions: [30, 52, 74, 118, 140], columns: [0, 4, 8, 4, 0] });
  const expected = [...program.slice(0, 2), '        print("Il1")', ...program.slice(3), "return 0"];
  const review = await reviewDocumentCodes(photo, source, { readImage, request: async () => ({ lines: expected, uncertain: [] }) });
  assert.deepEqual(review.blocks[0].lines.map(line => line.text), expected);
  assert.equal(review.blocks[0].lines[2].indentUncertain, true);
});

test("a short labelled code without lookalikes can be checked with OCR evidence only", async () => {
  const review = await reviewDocumentCodes(layoutOf(["Код: AB28-FK73"]), source, {
    readImage, request: async ({ image: part, evidence }) => {
      assert.equal(part, null);
      assert.equal(evidence.boxes.length, 1);
      return { lines: ["AB28-FK73"], uncertain: [] };
    }
  });
  assert.equal(review.blocks[0].status, "ready");
  assert.equal(review.blocks[0].input, "text");
});

test("a text disagreement requests the image with neighbouring lines and preserves mixed prose", async () => {
  const lines = ["Скопируйте код.", "Код: AB28-FK73", "Затем нажмите «Сохранить»."];
  const inputs = [];
  const review = await reviewDocumentCodes(layoutOf(lines), source, { readImage,
    request: async ({ evidence, image: part }) => {
      inputs.push(part?.input || "text");
      assert.equal(evidence.before, lines[0]);
      assert.equal(evidence.after, lines[2]);
      return { lines: ["AB28-FK78"], uncertain: [] };
    }
  });
  assert.deepEqual(inputs, ["text", "crop"]);
  assert.equal(review.codeOnly, false);
  assert.equal(review.blocks[0].text, lines[0]);
  assert.equal(review.blocks[1].lines[0].prefix, "Код: ");
  assert.equal(review.blocks[1].lines[0].text, "AB28-FK73");
  assert.equal(review.blocks[2].text, lines[2]);
});

test("an image mismatch never starts a model request, and transport failure retains the OCR", async () => {
  const layout = layoutOf(shorts);
  const request = async () => { throw new Error("model unavailable"); };
  assert.equal(await reviewDocumentCodes(layout, source, {
    readImage: async () => Buffer.from("another image"),
    request: () => assert.fail("request must not run")
  }), null);
  const review = await reviewDocumentCodes(layout, source, { readImage, request });
  assert.equal(review.blocks[0].status, "error");
  assert.deepEqual(review.blocks[0].lines.map(line => line.text), shorts);
});

test("a model can rule out a suspected fragment without overriding clear labels", async () => {
  const request = async () => ({ lines: [], uncertain: [], notCode: true });
  assert.equal(await reviewDocumentCodes(layoutOf(shorts), source, { readImage, request }), null);
  const labelled = await reviewDocumentCodes(layoutOf(["Коды игры:", ...shorts]), source, { readImage, request });
  assert.deepEqual(labelled.blocks[0].lines.map(line => line.text), shorts);
  assert.equal(labelled.blocks[0].status, "review");
});

test("photo, cabinet document, guest and control projections keep the same code review", () => {
  const codeReview = { codeOnly: true, blocks: [{ kind: "short", status: "ready", lines: [{ text: shorts[0] }] }] };
  const photo = { id: 8, filename: "sample", status: "processed", ocr_text: shorts[0], code_review: codeReview };
  assert.deepEqual(mapPhotoInfo(photo).codeReview, codeReview);
  assert.deepEqual(mapGuestDocumentInfo(photo).codeReview, codeReview);
  assert.deepEqual(mapDocument({ id: "document", pages: [photo] }, { detail: true }).pages[0].codeReview, codeReview);
  for (const audience of ["guest", "free", "paid"]) {
    assert.deepEqual(mapOcrReviewResult("sample", shorts[0], { codeReview }, "processed", audience).codeReview, codeReview);
  }
});
