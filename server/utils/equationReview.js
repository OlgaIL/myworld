import { layoutWords } from "./tableLayout.js";

export const EQUATION_PLACEHOLDER = "[W2Y_EQUATION_1]";
const normalize = (text) => text.replace(/\s/gu, "").replace(/[−–—]/gu, "-")
  .replace(/[·∙•⋅×]/gu, "*").replace(/÷/gu, "/");
const numberExpression = /^[\d\s.,()+−–—*·∙•⋅×÷/:-]+$/u;
const namedInstruction = /(?:^|\s)реш(?:и|ите)\s+уравнение\s*[.!:]?$/iu;

// A label explicitly calls for an equation, but the next OCR line has no variable.
export function detectEquationReview(layout) {
  const lines = layout?.text?.split(/\r?\n/u).map(line => line.trim()).filter(Boolean) || [];
  const candidates = lines.filter((line, index) => {
    if (!index || !namedInstruction.test(lines[index - 1])) return false;
    const sides = line.split("=");
    return sides.length === 2 && sides.every(side => numberExpression.test(side) && /\d/u.test(side));
  });
  if (candidates.length !== 1 || !layout.width || !layout.height) return null;
  const original = candidates[0];
  if (layout.text.includes(EQUATION_PLACEHOLDER) || layout.text.split(original).length !== 2) return null;
  const words = layoutWords(layout.textAnnotations);
  const formulaWords = words.filter(word => word.text === "=" || word.text.split("=").every(text => !text || numberExpression.test(text)));
  const matches = [];
  for (const anchor of formulaWords.filter(word => word.text.includes("="))) {
    const row = formulaWords.filter(word => Math.abs(word.y - anchor.y) <= anchor.height * 0.55)
      .sort((a, b) => a.left - b.left);
    const anchorIndex = row.indexOf(anchor);
    let first = anchorIndex;
    let last = anchorIndex;
    while (first > 0 && row[first].left - row[first - 1].right <= anchor.height * 1.6) first--;
    while (last + 1 < row.length && row[last + 1].left - row[last].right <= anchor.height * 1.6) last++;
    const span = row.slice(first, last + 1);
    if (normalize(span.map(word => word.text).join("")) !== normalize(original)) continue;
    const pad = Math.ceil(anchor.height * 0.65);
    const left = Math.max(0, Math.floor(span[0].left) - pad);
    const right = Math.min(layout.width, Math.ceil(span.at(-1).right) + pad);
    const top = Math.max(0, Math.floor(Math.min(...span.map(word => word.top))) - pad);
    const bottom = Math.min(layout.height, Math.ceil(Math.max(...span.map(word => word.bottom))) + pad);
    if (right > left && bottom > top) matches.push({ left, top, width: right - left, height: bottom - top });
  }
  return matches.length === 1 ? { original, crop: matches[0], markedText: layout.text.replace(original, EQUATION_PLACEHOLDER) } : null;
}

export function applyEquationReview(document, original) {
  const equation = typeof document.equation === "string" ? document.equation.trim() : "";
  const variable = /[a-zа-яёα-ω]/giu;
  const normalized = normalize(equation);
  const letters = [...normalized.matchAll(variable)];
  if (!equation || /[\r\n]/u.test(equation) || letters.length !== 1 || normalized.replace(variable, "") !== normalize(original)) return false;
  // The model must preserve exactly one placeholder in the full document.
  const entries = document.formattedContent.blocks.flatMap(block => block.type === "list"
    ? block.items.map((text, i) => ({ values: block.items, key: i, text }))
    : [{ values: block, key: "text", text: block.text }]);
  const markers = entries.filter(entry => entry.text.includes(EQUATION_PLACEHOLDER));
  if (markers.length !== 1 || markers[0].text.split(EQUATION_PLACEHOLDER).length !== 2) return false;
  const { values, key, text } = markers[0];
  // Keep the source glyphs and spacing; insert only the letter visible on the crop.
  const insertAt = [...original.matchAll(/\S/gu)][letters[0].index]?.index ?? original.length;
  const restored = original.slice(0, insertAt) + letters[0][0] + original.slice(insertAt);
  values[key] = text.replace(EQUATION_PLACEHOLDER, restored);
  document.hasFormulas = true;
  return true;
}
