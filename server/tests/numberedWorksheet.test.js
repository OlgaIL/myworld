import assert from "node:assert/strict";
import test from "node:test";
import { processTimeweb } from "../services/timewebAiService.js";
import { detectNumberedWorksheet, reconcileNumberedWorksheet } from "../utils/numberedWorksheet.js";

const annotation = (description, x, y, width = 25) => ({
  description, boundingPoly: { vertices: [
    { x, y }, { x: x + width, y }, { x: x + width, y: y + 20 }, { x, y: y + 20 }
  ] }
});
const items = (start) => Array.from({ length: 6 }, (_, index) => `${start + index - 30} : 2 + 5 =`);

function layout() {
  const words = [annotation("Реши примеры.", 35, 20, 125)];
  for (const [start, x] of [[41, 35], [47, 300]]) {
    for (const [index, item] of items(start).entries()) {
      const y = 60 + index * 36;
      const [dividend, ...rest] = item.split(" ");
      words.push(annotation(`${start + index}.`, x, y, 24), annotation(`${dividend} ${rest.slice(1).join(" ")}`, x + 36, y, 105));
    }
  }
  words.push(annotation("5 мин 30 с", 35, 295, 90));
  return { width: 580, textAnnotations: [{ description: "OCR" }, ...words] };
}

const list = (start, numbered = true) => ({
  type: "list", ordered: true, ...(numbered ? { start } : {}), items: items(start)
});

test("uses source coordinates to restore exercise numbering, order and footer", () => {
  const worksheet = detectNumberedWorksheet(layout());
  assert.deepEqual(worksheet.groups.map(group => group.start), [41, 47]);
  const checked = reconcileNumberedWorksheet({ blocks: [list(47), list(41, false)] }, worksheet);
  assert.deepEqual(checked, { content: { blocks: [
    { type: "paragraph", text: "Реши примеры." }, list(41), list(47),
    { type: "paragraph", text: "5 мин 30 с" }
  ] }, digitDisagreement: false });
});

test("does not accept missing lists, wrong starts or completed answers", () => {
  const worksheet = detectNumberedWorksheet(layout());
  assert.equal(reconcileNumberedWorksheet({ blocks: [list(41)] }, worksheet), null);
  assert.equal(reconcileNumberedWorksheet({ blocks: [list(41), { ...list(47), start: 48 }] }, worksheet), null);
  const completed = list(41);
  completed.items[0] += " 11";
  assert.equal(reconcileNumberedWorksheet({ blocks: [completed, list(47)] }, worksheet), null);
});

test("does not route ordinary multi-column text or incomplete numbering to vision", () => {
  const nonMath = layout();
  for (const word of nonMath.textAnnotations) word.description = word.description.replaceAll("=", "г.");
  assert.equal(detectNumberedWorksheet(nonMath), null);
  const incomplete = layout();
  incomplete.textAnnotations.find(word => word.description === "43.").description = "4З.";
  assert.equal(detectNumberedWorksheet(incomplete), null);
});

test("keeps a right-aligned two-digit marker and a marker joined to an expression", () => {
  const source = layout();
  for (const word of source.textAnnotations) {
    const marker = /^(\d+)\.$/u.exec(word.description);
    if (!marker) continue;
    const number = Number(marker[1]) + 58;
    word.description = `${number}.`;
    if (number === 99) {
      word.boundingPoly.vertices[0].x += 10;
      word.boundingPoly.vertices[3].x += 10;
    }
    if (number === 108) word.description += "830-9";
  }
  const result = detectNumberedWorksheet(source);
  assert.deepEqual(result.groups.map(group => [group.start, group.rows.length]), [[99, 6], [105, 6]]);
  assert.match(result.groups[1].rows[3].ocr, /^830-9 /u);
});

test("crops a tall screenshot for vision and retains OCR captions separately", () => {
  const source = layout();
  source.height = 1000;
  for (const word of source.textAnnotations.slice(1)) {
    for (const vertex of word.boundingPoly.vertices) vertex.y += 350;
  }
  const result = detectNumberedWorksheet(source);
  assert.deepEqual(result.crop, { left: 0, top: 370, width: 580, height: 280 });
  assert.equal(result.groups[0].before, "Реши примеры.");
  assert.equal(result.footer, "5 мин 30 с");
});

test("Timeweb worksheet call carries source ranges and the photo once", async () => {
  const worksheet = detectNumberedWorksheet(layout());
  const imageUrl = "data:image/jpeg;base64,ZmFrZQ==";
  const formattedContent = { blocks: [list(41), list(47)] };
  const examples = Object.fromEntries(formattedContent.blocks.flatMap(block => block.items.map((item, index) => [block.start + index, item])));
  const raw = JSON.stringify({ examples });
  let calls = 0;
  const result = await processTimeweb("OCR", {
    timeweb: { enabled: true, apiKey: "fake", baseURL: "https://offline.invalid/v1", model: "fake", timeoutMs: 2000, maxTokens: 600 },
    worksheet: { ...worksheet, imageUrl }, logger: { info() {}, warn() {}, error() {} },
    fetchImplementation: async (_url, init) => {
      calls++;
      const [system, user] = JSON.parse(init.body).messages;
      assert.match(system.content, /Пиши всё выражение с первого числа/u);
      assert.match(user.content[0].text, /41–46, 47–52/u);
      assert.deepEqual(user.content[1], { type: "image_url", image_url: { url: imageUrl, detail: "high" } });
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: raw } }] });
    }
  });
  assert.equal(calls, 1);
  assert.equal(result.error, undefined);
  assert.equal(result.textQuality, "full_text");
  assert.equal(result.title, "Арифметические примеры №41–52");
  assert.deepEqual(result.formattedContent.blocks.filter(block => block.type === "list"), formattedContent.blocks);
  assert.match(result.cleanText, /^41\. 11 : 2 \+ 5 =$/mu);
});
