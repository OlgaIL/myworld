import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { buildGoogleOcrLayout } from "../utils/ocrLayout.js";
import { detectFormulas } from "../utils/formulaDetection.js";
import { detectCodeRegions } from "../utils/codeDetection.js";
import { verifyFormulaRadicals } from "../utils/formulaRadical.js";
import { formatReviewedMathExercises, locateMathExercises, readMathExerciseCrops } from "../services/mathExerciseReadback.js";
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
  assert.deepEqual(detectFormulas(artifact(["Решите уравнение", "3 · (17 + 2) = 60"])), []);
  assert.deepEqual(detectFormulas(artifact(["3 + 4 =", "7 × 12 ="])), []);
  assert.deepEqual(detectFormulas(artifact(["A    B   C", "15,75"])), []);
  assert.deepEqual(detectFormulas(artifact(["P6V - 900-", "52 мин."])), []);
});

test("keeps aligned Excel expressions paired with their wrapped conditions across a narrow gutter", async () => {
  const rows = [
    ["Выделить дату", "раньше сегодняшней", "=$С2<СЕГОДНЯ()"],
    ["Выделить срочные", "задачи", '=ЕЧИСЛО(ПОИСК("срочно";$В2))'],
    ["Выделить каждую", "вторую строку", "=ОСТАТ(СТРОКА();2)=0"]
  ];
  const at = (description, left, y, width = description.length * 8) => ({
    description, boundingPoly: { vertices: [
      { x: left, y }, { x: left + width, y }, { x: left + width, y: y + 20 }, { x: left, y: y + 20 }
    ] }
  });
  const text = [...rows.map(row => row.slice(0, 2).join("\n")), ...rows.map(row => row[2])].join("\n");
  const annotations = rows.flatMap(([label, continuation, expression], index) => {
    const [first, ...rest] = label.split(" ");
    const y = 30 + index * 75;
    return [at(first, 20, y, 80), at(rest.join(" "), 107, y, 144), at(expression, 276, y),
      at(continuation, 20, y + 24)];
  });
  const layout = buildGoogleOcrLayout({ fullTextAnnotation: { pages: [{ width: 900, height: 600 }] },
    textAnnotations: [{ description: text }, ...annotations] }, image, text);
  const detected = detectFormulas(layout);
  assert.deepEqual(detected.map(({ condition, ocr, type, confidence }) => [condition, ocr, type, confidence]),
    rows.map(([first, rest, expression]) => [`${first} ${rest}`, expression, "excel", "clear"]));
  assert.ok(detected.every(item => item.box.left > 251 && item.words.length === 1));

  const read = await recognizeFormulaFragments({ image, layout, candidates: detected,
    complete: async () => answer([
      { id: "1", type: "excel", text: "=$C2<СЕГОДНЯ()", uncertain: false },
      { id: "3", type: "excel", text: rows[2][2], uncertain: false }
    ]) });
  assert.deepEqual(read.formulas.map(item => item.condition), ["Выделить дату раньше сегодняшней", "Выделить каждую вторую строку"]);
  assert.deepEqual(read.diagnostic.omittedExcelIds, ["2"]);

  const legacy = { id: "1", type: "excel", anchor: rows[2][2], text: rows[2][2], uncertain: false };
  const saved = await readFormulaState({ id: 843, user_id: 1 }, { execute: async () => ({ rows: [{
    formula_state: { status: "ready", items: [legacy] }, formula_layout: layout
  }] }) });
  assert.equal(saved.hasSuggested, true);
  assert.equal(saved.hasExcelTable, true);
  assert.deepEqual(saved.items, [{ ...legacy, id: "3", condition: "Выделить каждую вторую строку" }]);

  const pending = await readFormulaState({ id: 312, guest_session_id: 1 }, { guest: true,
    execute: async (_sql, params) => {
      assert.deepEqual(params, [312, 1]);
      return { rows: [{ formula_state: { status: "processing", leaseUntil: Date.now() + 1000 }, formula_layout: layout }] };
    }
  });
  assert.equal(pending.hasExcelTable, true);
  assert.deepEqual(pending.items, []);
});

test("keeps numbered exercises in their section and retains independent formulas on a mixed page", async () => {
  const layout = artifact(["Реши примеры.", "1. 35 + (17 − 2) =", "2. 100 − 27 =", "Справка:",
    "sin² x + cos² x = 1", "2H₂ + O₂ → 2H₂O", excel]);
  const detected = detectFormulas(layout, { includeExercises: true });
  assert.equal(detected.filter(item => item.exercise).length, 2);
  assert.deepEqual(detectFormulas(layout).map(item => item.type), ["math", "chemistry", "excel"]);
  const saved = detected.map(({ id, type, ocr }) => ({ id, type, text: ocr, anchor: ocr }));
  const record = { id: 1, user_id: 2 };
  const state = await readFormulaState(record, { execute: async () => ({ rows: [{
    formula_state: { status: "ready", items: saved }, formula_layout: layout
  }] }) });
  assert.deepEqual(state.items.map(item => item.type), ["math", "chemistry", "excel"]);

  const worksheet = artifact(["1. Вычислить:", "sin² x + cos² x =", "2. Решить уравнение:", "cos² x = 1"]);
  assert.equal(await startDocumentFormulas(record, { layout: worksheet,
    execute: async () => assert.fail("Exercises should not reserve formula processing") }), null);
  for (const status of ["ready", "suggested", "processing"]) {
    assert.equal(await readFormulaState(record, { execute: async () => ({ rows: [{
      formula_state: { status, items: saved }, formula_layout: worksheet
    }] }) }), null);
  }
});

test("reads numbered exercise crops in order and rejects missing or uncertain tasks before formatting", async () => {
  const layout = artifact(["4. Вычислить:", "sin² x + cos² x =", "5. Найдите значение:", "√2 cos² (5π/8)"]);
  const [first, second] = locateMathExercises(layout);
  assert.equal(first.crop.top + first.crop.height, second.crop.top);
  const tasks = [
    { number: 4, lines: ["Вычислить:", "sin² x + cos² x ="], uncertain: false },
    { number: 5, lines: ["Найдите значение:", "√2 cos² (5π/8)"], uncertain: false }
  ];
  const accept = await readMathExerciseCrops({ image, layout, options: {}, complete: async ({ messages }) => {
    const [label1, crop1, label2, crop2] = messages[1].content;
    assert.deepEqual([label1.text, label2.text], ["Task 4", "Task 5"]);
    for (const crop of [crop1, crop2]) assert.match(crop.image_url.url, /^data:image\/png;base64,/u);
    return { choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ tasks }) } }] };
  } });
  assert.deepEqual(formatReviewedMathExercises(accept.tasks, layout).blocks[0], {
    type: "list", ordered: true, start: 4, items: tasks.map(task => task.lines.join("\n"))
  });
  assert.throws(() => formatReviewedMathExercises(tasks.slice(1), layout), /REVIEW_UNVERIFIED/u);
  assert.throws(() => formatReviewedMathExercises([{ ...tasks[0], uncertain: true }, tasks[1]], layout), /REVIEW_UNVERIFIED/u);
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

test("keeps a simple OCR-attested chemical species when its LaTeX is absent", () => {
  const candidate = { id: "1", type: "chemistry", ocr: "RCOO °" };
  const response = text => JSON.stringify({ formulas: [{ id: "1", type: "chemistry", text, uncertain: false }] });
  assert.deepEqual(parseFormulaResponse(response("RCOO•"), [candidate], candidate.ocr), [
    { id: "1", type: "chemistry", text: "RCOO•", uncertain: false, anchor: candidate.ocr }
  ]);
  assert.throws(() => parseFormulaResponse(response("RCOO⁻"), [candidate], candidate.ocr));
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

test("anchors a reaction split across OCR lines only when the occurrence is unique", () => {
  const ocr = "2H 2 + O 2 → 2H2O";
  const candidate = { id: "1", type: "chemistry", ocr };
  const item = { id: candidate.id, type: candidate.type, text: "2H₂ + O₂ → 2H₂O",
    latex: "2\\mathrm{H}_2 + \\mathrm{O}_2 \\rightarrow 2\\mathrm{H}_2\\mathrm{O}", uncertain: false };
  const source = "Химическая реакция\n2H 2 + O 2 →\n2H2O";
  const payload = JSON.stringify({ formulas: [item] });
  assert.equal(parseFormulaResponse(payload, [candidate], source)[0].anchor, ocr);
  assert.equal(parseFormulaResponse(payload, [candidate], source + "\n" + ocr)[0].anchor, null);
});

test("keeps a chemical reaction despite OCR artifacts and uses verified charge notation for copying", () => {
  const ocr = "2HgO → > 2Hg + 0₂ ↑";
  const [candidate] = detectFormulas(artifact([ocr]));
  assert.equal(candidate.type, "chemistry");
  const input = JSON.stringify({ formulas: [{ id: candidate.id, type: "math", text: "2HgO → 2Hg + O₂↑",
    latex: "2\\mathrm{HgO} \\to 2\\mathrm{Hg} + \\mathrm{O}_2\\uparrow", uncertain: false }] });
  assert.equal(parseFormulaResponse(input, [candidate], ocr)[0].type, "chemistry");
  const ion = { id: "1", type: "chemistry", text: "SO42-", latex: "\\mathrm{SO}_4^{2-}", uncertain: false };
  assert.equal(publicFormulaState({ items: [ion] }).items[0].text, "SO₄²⁻");
  const aluminate = { id: "2", type: "chemistry", text: "КОН + HAlO₂ = KAlO₂ + Н20",
    latex: "\\mathrm{KOH} + \\mathrm{HAlO_2} = \\mathrm{KAlO_2} + \\mathrm{H_2O}", uncertain: false };
  assert.equal(publicFormulaState({ items: [aluminate] }).items[0].text, "KOH + HAlO₂ = KAlO₂ + H₂O");
  const reversible = { id: "3", type: "chemistry", text: "MnOH+ ↔ Mn2+ + OH-",
    latex: "\\mathrm{MnOH}^{+} \\leftrightarrow \\mathrm{Mn}^{2+} + \\mathrm{OH}^{-}", uncertain: false };
  assert.equal(publicFormulaState({ items: [reversible] }).items[0].text, "MnOH⁺ ↔ Mn²⁺ + OH⁻");
  assert.deepEqual(detectFormulas(artifact(["= = −24 − 8 + 4i", "= 0"])), []);
});

test("records chemical candidates omitted by the provider without starting another request", async () => {
  const layout = artifact(["KOH + HAlO2 = KAlO2 + H2O", "SO₄²⁻"]);
  const candidates = detectFormulas(layout);
  assert.equal(candidates.length, 2);
  const [first, omitted] = candidates;
  let requests = 0;
  const state = await collectFormulaResult({ image, layout, candidates, hasSuggested: false,
    recognize: input => recognizeFormulaFragments({ ...input, complete: async ({ messages }) => {
      requests++;
      const [evidence, firstLabel, firstCrop, secondLabel, secondCrop] = messages[1].content;
      const { candidates: sent, chemistryNote } = JSON.parse(evidence.text);
      assert.deepEqual(sent.map(item => item.id), [first.id, omitted.id]);
      assert.match(chemistryNote, /each candidate ID independently/u);
      assert.match(firstLabel.text, new RegExp(`candidate ${first.id}\\.`));
      assert.match(secondLabel.text, new RegExp(`candidate ${omitted.id}\\.`));
      for (const crop of [firstCrop, secondCrop]) assert.match(crop.image_url.url, /^data:image\/png;base64,/u);
      return answer([{ id: first.id, type: "chemistry", text: "KOH + HAlO₂ = KAlO₂ + H₂O",
        latex: "KOH + HAlO_2 = KAlO_2 + H_2O", uncertain: false }]);
    } })
  });
  assert.equal(requests, 1);
  assert.equal(state.status, "ready");
  assert.equal(state.hasSuggested, true);
  assert.deepEqual(state.items.map(item => item.id), [first.id]);
  assert.deepEqual(state.diagnostic.omittedChemistryIds, [omitted.id]);
});

test("groups chemistry across rotated OCR words and sends an upright crop with matching coordinates", async () => {
  const ocr = "КОН + HAlO2 = KAlO2 + Н20";
  const descriptions = ocr.split(" ");
  const rotated = descriptions.map((description, index) => {
    const x = 70 + index * 36;
    return { description, boundingPoly: { vertices: [
      { x: 120, y: 600 - x }, { x: 120, y: 580 - x },
      { x: 142, y: 580 - x }, { x: 142, y: 600 - x }
    ] } };
  });
  const layout = buildGoogleOcrLayout({ fullTextAnnotation: { pages: [{ width: 900, height: 600 }] },
    textAnnotations: [{ description: ocr }, ...rotated] }, image, ocr);
  const candidates = detectFormulas(layout);
  assert.deepEqual(candidates.map(({ ocr, type, rotation }) => [ocr, type, rotation]), [[ocr, "chemistry", 90]]);
  const result = await recognizeFormulaFragments({ image, layout, candidates, mode: "image", complete: async ({ messages }) => {
    const [context, photo] = messages[1].content;
    const input = JSON.parse(context.text);
    assert.equal(input.candidateCoordinateSpace, "pixels in the attached upright crop");
    const crop = await sharp(Buffer.from(photo.image_url.url.split(",")[1], "base64")).metadata();
    assert.ok(crop.width > crop.height);
    const [first, second] = input.candidates[0].words;
    assert.ok(first.left < second.left);
    assert.equal(first.top, second.top);
    return answer([{ id: candidates[0].id, type: "chemistry", text: "KOH + HAlO₂ = KAlO₂ + H₂O",
      latex: "\\mathrm{KOH} + \\mathrm{HAlO}_2 = \\mathrm{KAlO}_2 + \\mathrm{H}_2\\mathrm{O}", uncertain: false }]);
  } });
  assert.equal(result.formulas[0].anchor, ocr);
});

test("reserves doubtful fragments without launching a model and keeps existing formulas on failure", async () => {
  const layout = artifact(["=7+5"]);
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
