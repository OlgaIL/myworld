import assert from "node:assert/strict";
import test from "node:test";
import { applyEquationReview, detectEquationReview, EQUATION_PLACEHOLDER } from "../utils/equationReview.js";

const source = "(+217) • 12=10 032";
const text = `3. Реши уравнение\n${source}\nC`;
const rectangle = (description, left, right, y) => ({
  description, boundingPoly: { vertices: [
    { x: left, y }, { x: right, y }, { x: right, y: y + 20 }, { x: left, y: y + 20 }
  ] }
});
const layout = {
  width: 800, height: 300, text, textAnnotations: [
    { description: text },
    rectangle("(", 6, 14, 220), rectangle("+217", 20, 72, 220),
    rectangle(")", 74, 82, 220), rectangle("•", 88, 98, 220),
    rectangle("12", 102, 120, 220), rectangle("=", 124, 134, 220),
    rectangle("10", 140, 158, 220), rectangle("032", 162, 190, 220),
    rectangle("C", 742, 759, 220)
  ]
};

test("crops a variable-free equation under its heading, excluding the interface", () => {
  const found = detectEquationReview(layout);
  assert.equal(found.original, source);
  assert.match(found.markedText, /\[W2Y_EQUATION_1\]/u);
  assert.deepEqual(found.crop, { left: 0, top: 207, width: 203, height: 46 });
  assert.equal(detectEquationReview({ ...layout, text: text.replace("Реши уравнение", "Вычисли") }), null);
  assert.equal(detectEquationReview({ ...layout, text: text.replace("(+", "(c+") }), null);
});

test("replaces the marker with a corroborated variable without changing the operands", () => {
  const response = expression => ({
    equation: expression, formattedContent: { blocks: [
      { type: "paragraph", text: `3. Реши уравнение ${EQUATION_PLACEHOLDER}` }
    ] }
  });
  const checked = response("(с + 217) · 12 = 10 032");
  assert.equal(applyEquationReview(checked, source), true);
  assert.equal(checked.hasFormulas, true);
  assert.equal(checked.formattedContent.blocks[0].text, "3. Реши уравнение (с+217) • 12=10 032");
  assert.equal(applyEquationReview(response("(c + 271) · 12 = 10 032"), source), false);
  assert.equal(applyEquationReview(response("(c - 217) · 12 = 10 032"), source), false);
  assert.equal(applyEquationReview(response("(c + 217) · 12 = 10 032\nОтвет"), source), false);
  assert.equal(applyEquationReview(response(source), source), false);
  const duplicate = response("(с + 217) · 12 = 10 032");
  duplicate.formattedContent.blocks.push({ type: "paragraph", text: EQUATION_PLACEHOLDER });
  assert.equal(applyEquationReview(duplicate, source), false);
});
