import assert from "node:assert/strict";
import test from "node:test";
import { mergeFormattedFormulas } from "./mergeFormattedFormulas.js";
import { getFormattedHtml, getFormattedText } from "./formattedClipboard.js";

test("uses the same formula in the screen and both full document clipboard formats", () => {
  const original = "=ЕСЛИ(SB2>=1,5;'Лист 2'!CS3;0)";
  const item = { id: "1", type: "excel", anchor: original, text: "=ЕСЛИ($B2>=1,5;'Лист 2'!C$3;0)" };
  const input = { blocks: [{ type: "paragraph", text: `Формула Excel: ${original}` }] };
  const result = mergeFormattedFormulas(input, [item]);
  assert.deepEqual([...result.inserted], ["1"]);
  assert.equal(result.rendered.get(input.blocks[0].text)[1], item);
  assert.equal(getFormattedText(result.content), `Формула Excel: ${item.text}`);
  assert.match(getFormattedHtml(result.content), /\$B2&gt;=1,5;&#39;Лист 2&#39;!C\$3;0/u);
  assert.equal(input.blocks[0].text, `Формула Excel: ${original}`);
});

test("returns conditions and confirmed Excel expressions to rows in both clipboard formats", () => {
  const conditions = ["Дата раньше сегодняшней", "Слово «срочно»"];
  const originals = ["=$С2<СЕГОДНЯ()", '=ЕЧИСЛО(ПОИСК("срочно";$В2))'];
  const confirmed = ["=$C2<СЕГОДНЯ()", '=ЕЧИСЛО(ПОИСК("срочно";$B2))'];
  const formulas = conditions.map((condition, index) => ({
    id: String(index + 1), type: "excel", condition, anchor: originals[index], text: confirmed[index]
  }));
  const content = { blocks: ["Примечание", ...conditions, ...originals, "Дополнительный текст"]
    .map(text => ({ type: "paragraph", text })) };
  const result = mergeFormattedFormulas(content, formulas);
  assert.deepEqual(result.content.blocks[1], {
    type: "table", headers: [], excelFormulaColumn: 1, rows: conditions.map((condition, index) => [condition, confirmed[index]])
  });
  assert.match(getFormattedText(result.content), /Дата раньше сегодняшней\t=\$C2<СЕГОДНЯ\(\)\nСлово «срочно»\t=ЕЧИСЛО/u);
  assert.match(getFormattedHtml(result.content), /Дата раньше сегодняшней<\/td><td[^>]*>=\$C2&lt;СЕГОДНЯ\(\)<\/td>/u);
  const html = getFormattedHtml(result.content);
  assert.match(html, /<google-sheets-html-origin><table data-sheets-root="1"/u);
  assert.match(html, /white-space:normal;[^>]*>Дата раньше сегодняшней<\/td>/u);
  assert.match(html, /data-sheets-value="\{&quot;1&quot;:2,&quot;2&quot;:&quot;=\$C2&lt;СЕГОДНЯ\(\)&quot;\}"[^>]+white-space:nowrap/u);
  assert.deepEqual(result.content.blocks.at(-1), content.blocks.at(-1));
  const partial = mergeFormattedFormulas(content, [formulas[0], { ...formulas[1], uncertain: true }]);
  assert.ok(!partial.content.blocks.some(block => block.type === "table"));
});

test("keeps ambiguous, overlapping and uncertain formulas out of the formatted copy", () => {
  const formula = { id: "1", anchor: "H2O", text: "H₂O" };
  const input = { blocks: [{ type: "list", items: ["1) H2O", "2) H2O"] },
    { type: "paragraph", text: "Запись CH2O. Заряд SO4 2-." }] };
  assert.equal(mergeFormattedFormulas(input, [formula, { id: "2", anchor: "SO4 2-", text: "SO₄²⁻", uncertain: true }]).content, input);
  const list = { blocks: [{ type: "list", items: ["1) H2O", "2) CO2"] }] };
  const result = mergeFormattedFormulas(list, [formula]);
  assert.equal(getFormattedText(result.content), "1. H₂O\n2. CO2");
  assert.ok(result.rendered.has("H2O"));
});

test("replaces a verified fraction tail with the formula and preserves following prose", () => {
  const formula = { id: "2", type: "math", anchor: "S = vot +", text: "S = v₀t + at²/2" };
  const content = { blocks: [{ type: "paragraph", text: "Формула пути: S = vot + at2 / 2. Далее текст." }] };
  const merged = mergeFormattedFormulas(content, [formula]);
  assert.deepEqual([...merged.inserted], ["2"]);
  assert.equal(getFormattedText(merged.content), "Формула пути: S = v₀t + at²/2. Далее текст.");
  assert.deepEqual(merged.rendered.get(content.blocks[0].text), ["Формула пути: ", formula, ". Далее текст."]);
  const differentTail = { blocks: [{ type: "paragraph", text: "Формула пути: S = vot + at2 / 3." }] };
  assert.equal(mergeFormattedFormulas(differentTail, [formula]).content, differentTail);
});

test("keeps a reaction split within a paragraph in place and preserves the ion charge in both clipboard formats", () => {
  const reaction = { id: "1", type: "chemistry", anchor: "2H 2 + O 2 → 2H2O", text: "2H₂ + O₂ → 2H₂O" };
  const ion = { id: "2", type: "chemistry", anchor: "SO42-", text: "SO₄²⁻" };
  const input = { blocks: [
    { type: "heading", text: "Химия" },
    { type: "paragraph", text: "2H 2 + O 2 →\n2H2O" },
    { type: "paragraph", text: "Ион SO42-." }
  ] };
  const merged = mergeFormattedFormulas(input, [reaction, ion]);
  assert.deepEqual([...merged.inserted], ["1", "2"]);
  assert.equal(getFormattedText(merged.content), "Химия\n\n2H₂ + O₂ → 2H₂O\n\nИон SO₄²⁻.");
  assert.match(getFormattedHtml(merged.content), /<p>2H₂ \+ O₂ → 2H₂O<\/p>\n<p>Ион SO₄²⁻\.<\/p>/u);
});

test("places a reaction when the formatter changes lookalike OCR characters", () => {
  const formula = { id: "1", type: "chemistry", anchor: "КОН + HAlO2 = KAlO2 + Н20",
    text: "KOH + HAlO₂ = KAlO₂ + H₂O", latex: "\\mathrm{KOH} + \\mathrm{HAlO_2} = \\mathrm{KAlO_2} + \\mathrm{H_2O}" };
  const paragraph = "В «кислотной» форме. КОН + HAlO2 = KAlO2 + Н2О.";
  const block = { type: "paragraph", text: paragraph };
  const result = mergeFormattedFormulas({ blocks: [block] }, [formula]);
  assert.deepEqual(result.rendered.get(paragraph), ["В «кислотной» форме. ", formula, "."]);
  assert.equal(getFormattedText(result.content), `В «кислотной» форме. ${formula.text}.`);
  assert.match(getFormattedHtml(result.content), /KOH \+ HAlO₂ = KAlO₂ \+ H₂O\./u);
  assert.equal(mergeFormattedFormulas({ blocks: [block, block] }, [formula]).inserted.size, 0);
});
