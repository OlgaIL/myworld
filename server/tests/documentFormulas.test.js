import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { buildGoogleOcrLayout } from "../utils/ocrLayout.js";
import { detectFormulas } from "../utils/formulaDetection.js";
import { detectCodeRegions } from "../utils/codeDetection.js";
import { verifyFormulaRadicals } from "../utils/formulaRadical.js";
import { collectFormulaResult, parseFormulaResponse, publicFormulaState, readFormulaState,
  recognizeFormulaFragments, startDocumentFormulas } from "../services/documentFormulaService.js";

const line = (description, y) => ({ description, boundingPoly: { vertices: [
  { x: 70, y }, { x: 650, y }, { x: 650, y: y + 20 }, { x: 70, y: y + 20 }
] } });
const image = await sharp({ create: { width: 900, height: 600, channels: 3, background: "white" } }).png().toBuffer();
function artifact(lines) {
  const text = lines.join("\n");
  return buildGoogleOcrLayout({ fullTextAnnotation: { pages: [{ width: 900, height: 600 }] },
    textAnnotations: [{ description: text }, ...lines.map((value, index) => line(value, 30 + index * 75))] }, image, text);
}
const excel = "=ЕСЛИ($B2>=1,5;'Лист 2'!C$3;0)";
const answer = formulas => ({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ formulas }) } }] });

test("corrects cell letters in recognized and saved Excel formulas without changing the OCR anchor", () => {
  const ocr = "=ЕСЛИ($В2>=1,5;'Лист 2'!С$3;0)";
  const item = { id: "1", type: "excel", text: ocr, uncertain: false };
  assert.deepEqual(parseFormulaResponse(JSON.stringify({ formulas: [item] }), [{ ...item, ocr }], ocr),
    [{ ...item, text: excel, anchor: ocr }]);
  assert.deepEqual(publicFormulaState({ items: [{ ...item, anchor: ocr }] }).items,
    [{ ...item, text: excel, anchor: ocr }]);
  const complex = "=СУММ(В2:С3;'В2'!С4;В2:С3!С5;Таблица1[В2];\"В2\"\"С3\";имяВ2;В1048577;ХХХ1)";
  assert.equal(publicFormulaState({ items: [{ ...item, text: complex }] }).items[0].text,
    "=СУММ(B2:C3;'В2'!C4;В2:С3!C5;Таблица1[В2];\"В2\"\"С3\";имяВ2;В1048577;ХХХ1)");
});

test("detects Excel, mathematics and chemistry without treating values or prose as formulas", () => {
  const layout = artifact(["B3 fx " + excel, "x₁² − y ≤ 0", "2H₂ + O₂ → 2H₂O", "SO₄²⁻", "15,75", "Встреча в пятницу в 15:30."]);
  assert.deepEqual(detectFormulas(layout).map(({ type, confidence }) => [type, confidence]), [
    ["excel", "clear"], ["math", "clear"], ["chemistry", "clear"], ["chemistry", "clear"]
  ]);
  assert.deepEqual(detectFormulas(artifact(["Решите уравнение", "3 · (17 + 2) = 60"])).map(item => item.confidence), ["suggested"]);
  assert.deepEqual(detectFormulas(artifact(["A    B   C", "15,75"])), []);
  assert.deepEqual(detectFormulas(artifact(["P6V - 900-", "52 мин."])), []);
});

test("keeps decimal commas and gives nearby expressions separate candidates", () => {
  const text = "p = 14,3 ; S = p * r ; r = S / p";
  const tokens = text.split(" ");
  const layout = artifact([text]);
  layout.textAnnotations = [layout.textAnnotations[0], ...tokens.map((token, index) => {
    const x = 20 + index * 36;
    return { description: token, boundingPoly: { vertices: [
      { x, y: 180 }, { x: x + 24, y: 180 }, { x: x + 24, y: 200 }, { x, y: 200 }
    ] } };
  })];
  assert.deepEqual(detectFormulas(layout).map(item => item.ocr), ["p = 14,3", "S = p * r", "r = S / p"]);
});

test("keeps printed trigonometry and a continued result out of program detection", () => {
  const lines = ["Решение: имеем sin a = a/c = cos B = 44/125 = 0,325;",
    "a=c*sin a = 12,5 * 0,325 = 4,4;", "sinB=√1-cos² B = √1-(44/125)²", "= 0,936"];
  const layout = artifact(lines);
  assert.equal(detectCodeRegions(layout), null);
  const found = detectFormulas(layout);
  const root = found.find(item => item.ocr.includes("√"));
  assert.ok(root.ocr.endsWith("= 0,936"));
  assert.equal(found.filter(item => item.type === "excel").length, 0);
  const formula = { id: root.id, type: "math", text: "sin β = √(1 − cos² β) = √(1 − (44/125)²) = 0,936",
    latex: "\\sin \\beta = \\sqrt{1-\\cos^2\\beta} = \\sqrt{1-(44/125)^2} = 0,936", uncertain: false };
  assert.ok(parseFormulaResponse(JSON.stringify({ formulas: [formula] }), found, layout.text)[0].anchor);
  const commands = { ...formula, text: String.raw`sin \beta = \sqrt{1 - \cos^{2}\beta} = \sqrt{1 - (44/125)^{2}} = 0,936` };
  assert.equal(publicFormulaState({ items: [commands] }).items[0].text,
    "sin β = √(1 - cos²β) = √(1 - (44/125)²) = 0,936");
  assert.ok(detectCodeRegions(artifact(["def calculate(x):", "result = math.sin(x)", "return result"])));
  assert.ok(detectCodeRegions(artifact(["let result = sin(5,6);"])));
});

test("a malformed formula response entry does not hide another valid formula", async () => {
  const layout = artifact(["x² = 4", "y² = 9"]);
  const candidates = detectFormulas(layout);
  const partial = await collectFormulaResult({ image, layout, candidates, manual: true, hasSuggested: false,
    recognize: params => recognizeFormulaFragments({ ...params,
      complete: async () => answer([
        { id: 1, type: "math", text: "x² = 4", latex: "x^2=4", uncertain: false },
        { id: "2", type: "math", text: "y² = 9", uncertain: false }
      ]) }) });
  assert.equal(partial.status, "ready");
  assert.equal(partial.hasSuggested, true);
  assert.deepEqual(partial.items.map(item => item.id), ["1"]);
  assert.deepEqual(partial.diagnostic.rejected, [{ id: "2", reason: "INVALID_LATEX" }]);
});

test("groups every factor under a verified radical bar", async () => {
  const width = 110, height = 50;
  const image = Buffer.alloc(width * height, 255);
  image.fill(0, 15 * width + 15, 15 * width + 74);
  const words = [["√105", 10, 28], ["*", 34, 39], ["64", 44, 54], ["*", 56, 61],
    ["21", 64, 73], ["=", 82, 88]].map(([text, left, right]) => ({ text, left, right, top: 20, bottom: 36 }));
  const item = { id: "1", type: "math", text: "S = √105 * 64 * 21 = 1680", latex: "S = \\sqrt{105} * 64 * 21 = 1680", uncertain: false };
  const candidate = { id: "1", type: "math", ocr: item.text, words };
  const png = await sharp(image, { raw: { width, height, channels: 1 } }).png().toBuffer();
  const [verified] = await verifyFormulaRadicals([item], [candidate], png);
  assert.equal(verified.text, "S = √(105 * 64 * 21) = 1680");
  assert.match(verified.latex, /\\sqrt\{105\s+\\times\s+64\s+\\times\s+21\}/u);
  const noBar = await sharp(Buffer.alloc(width * height, 255), { raw: { width, height, channels: 1 } }).png().toBuffer();
  assert.equal((await verifyFormulaRadicals([item], [candidate], noBar))[0], item);
});

test("keeps a variable already recovered in the document when the separate formula pass missed it", async () => {
  const saved = { id: "1", type: "math", anchor: "( +217 ) • 12 = 10 032",
    text: "(+217) • 12 = 10 032", latex: "(+217) \\cdot 12 = 10\\,032", uncertain: false };
  const formula_state = { status: "ready", items: [saved] };
  const reviewed = "3. Реши уравнение\n(c+217) • 12=10 032";
  const state = await readFormulaState({ id: 1, user_id: 2 }, {
    execute: async () => ({ rows: [{ formula_state, clean_text: reviewed }] })
  });
  assert.equal(state.items[0].text, "(c+217) • 12 = 10 032");
  assert.equal(state.items[0].anchor, "(c+217) • 12=10 032");
  assert.equal(state.items[0].latex.replace(/\s+/gu, " "), "(c+217) \\cdot 12 = 10\\,032");
  for (const text of [reviewed.replace("217", "271"), reviewed.replace("3. Реши уравнение\n", ""), `${reviewed}\n${reviewed}`]) {
    assert.equal(publicFormulaState(formula_state, 0, text).items[0], saved);
  }
});

test("passes a literal Excel formula and compares text and verified crops separately", async () => {
  const ocr = "=ЕСЛИ(SB2>=1,5;'Лист 2'!CS3;0)";
  const layout = artifact([ocr]);
  const candidates = detectFormulas(layout);
  const complete = async ({ messages }) => {
    const [context, photo] = messages[1].content;
    assert.equal(JSON.parse(context.text).candidates[0].ocr, ocr);
    if (photo) assert.match(photo.image_url.url, /^data:image\/png;base64,/u);
    return answer([{ id: "1", type: "excel", text: photo ? excel : ocr, uncertain: false }]);
  };
  const text = await recognizeFormulaFragments({ image, layout, candidates, mode: "text", complete });
  const visual = await recognizeFormulaFragments({ image, layout, candidates, mode: "image", complete });
  assert.equal(text.formulas[0].text, ocr);
  assert.equal(visual.formulas[0].text, excel);
  assert.equal(visual.formulas[0].anchor, ocr);
  assert.equal(visual.input, "text_image");
  await assert.rejects(recognizeFormulaFragments({ image: Buffer.from("different file"), layout, candidates, complete }), /LAYOUT_NOT_VERIFIED/u);
});

test("keeps fraction, variable, charge, and reaction structure and refuses solved expressions", () => {
  const layout = artifact(["x1 2 - y / 2 ≤ 0", "SO4 2-", "2H₂ + O₂ → 2H₂O", "3 + 4 ="]);
  const candidates = [{ id: "1", type: "math", ocr: "x1 2 - y / 2 ≤ 0" }, { id: "2", type: "chemistry", ocr: "SO4 2-" },
    { id: "3", type: "chemistry", ocr: "2H₂ + O₂ → 2H₂O" }, { id: "4", type: "math", ocr: "3 + 4 =" }];
  const confirmed = [
    { id: "1", type: "math", text: "(x₁² − y)/2 ≤ 0", latex: "\\frac{x_1^2-y}{2}\\le 0", uncertain: false },
    { id: "2", type: "chemistry", text: "SO₄²⁻", latex: "\\mathrm{SO_4^{2-}}", uncertain: false },
    { id: "3", type: "chemistry", text: "2H₂ + O₂ → 2H₂O", latex: "2\\mathrm{H_2}+\\mathrm{O_2}\\to2\\mathrm{H_2O}", uncertain: false }
  ];
  assert.deepEqual(parseFormulaResponse(JSON.stringify({ formulas: confirmed }), candidates, layout.text).map(({ anchor, ...rest }) => rest), confirmed);
  assert.throws(() => parseFormulaResponse(JSON.stringify({ formulas: [{ id: "4", type: "math", text: "3 + 4 = 7",
    latex: "3+4=7", uncertain: false }] }), candidates, layout.text), /RESPONSE_INVALID/u);
  const repeated = parseFormulaResponse(JSON.stringify({ formulas: [confirmed[0]] }), candidates, `${layout.text}\n${layout.text}`);
  assert.equal(repeated[0].anchor, null);
});

test("reserves doubtful fragments without launching a model and keeps existing formulas on failure", async () => {
  const layout = artifact(["Решите уравнение", "3 · (17 + 2) = 60"]);
  const execute = async (sql, args) => {
    assert.match(sql, /join|update/u);
    assert.equal(args[1], "guest-owner");
    assert.equal(args[3], "suggested");
    assert.equal(args[6], 0);
    return { rows: [{ id: "3", formula_state: { status: "suggested", hasSuggested: true } }] };
  };
  const state = await startDocumentFormulas({ id: "2", guest_session_id: "guest-owner" }, { guest: true, layout, execute });
  assert.equal(state.status, "suggested");
  const known = [{ id: "1", type: "excel", text: excel }];
  const delta = await collectFormulaResult({ image, layout, candidates: [], known,
    recognize: async () => { throw new Error("MODEL_TIMEOUT"); } });
  assert.deepEqual(publicFormulaState({ items: known, ...delta }).items, known);
  assert.equal(publicFormulaState({ items: known, ...delta }).status, "error");
  assert.equal(publicFormulaState({ status: "processing", leaseUntil: 100 }, 101).status, "error");
  assert.equal(await readFormulaState({ id: "2" }, { guest: true, execute: () => assert.fail("Owner required") }), null);
});
