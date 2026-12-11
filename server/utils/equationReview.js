import { layoutWords } from "./tableLayout.js";

export const EQUATION_PLACEHOLDER = "[W2Y_EQUATION_1]";
const normalize = (text) => text.replace(/\s/gu, "").replace(/[−–—]/gu, "-")
  .replace(/[·∙•⋅×]/gu, "*").replace(/÷/gu, "/");
const numberExpression = /^[\d\s.,()+−–—*·∙•⋅×÷/:-]+$/u;
const namedInstruction = /(?:^|\s)реш(?:и|ите)\s+уравнение\s*[.!:]?$/iu;

function isNumericEquation(text) {
  const sides = text.split("=");
  return sides.length === 2 && sides.every(side => numberExpression.test(side) && /\d/u.test(side));
}

// A label explicitly calls for an equation, but the next OCR line has no variable.
export function detectEquationReview(layout) {
  const lines = layout?.text?.split(/\r?\n/u).map(line => line.trim()).filter(Boolean) || [];
  const candidates = lines.filter((line, index) => index > 0
    && namedInstruction.test(lines[index - 1]) && isNumericEquation(line));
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

function restoreEquationVariable(original, equation) {
  const variable = /[a-zа-яёα-ω]/giu;
  const normalized = normalize(equation);
  const letters = [...normalized.matchAll(variable)];
  if (!equation || /[\r\n]/u.test(equation) || letters.length !== 1 || normalized.replace(variable, "") !== normalize(original)) return null;
  // Keep the source glyphs and spacing; insert only the letter visible on the crop.
  const insertAt = [...original.matchAll(/\S/gu)][letters[0].index]?.index ?? original.length;
  return original.slice(0, insertAt) + letters[0][0] + original.slice(insertAt);
}

export function reconcileReviewedEquation(item, cleanText) {
  if (item.type !== "math" || item.uncertain || typeof item.anchor !== "string"
    || typeof item.text !== "string" || !cleanText
    || !isNumericEquation(item.anchor) || normalize(item.anchor) !== normalize(item.text)) return item;
  const lines = cleanText.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
  const matches = lines.flatMap((anchor, index) => {
    if (!index || !namedInstruction.test(lines[index - 1])) return [];
    const text = restoreEquationVariable(item.text, anchor);
    return text ? [{ anchor, text }] : [];
  });
  if (matches.length !== 1 || lines.filter(line => line === matches[0].anchor).length !== 1) return item;

  const { text, anchor } = matches[0];
  // This is a linear equation. Rebuild its LaTeX from the verified text.
  const latex = text.replace(/(?<=\d)\s+(?=\d)/gu, "\\,")
    .replace(/[·∙•⋅]/gu, "\\cdot ").replace(/×/gu, "\\times ").replace(/÷/gu, "\\div ")
    .replace(/[−–—]/gu, "-");
  return { ...item, text, anchor, latex };
}

export function applyEquationReview(document, original) {
  const equation = typeof document.equation === "string" ? document.equation.trim() : "";
  const restored = restoreEquationVariable(original, equation);
  if (!restored) return false;
  // The model must preserve exactly one placeholder in the full document.
  const entries = document.formattedContent.blocks.flatMap(block => block.type === "list"
    ? block.items.map((text, i) => ({ values: block.items, key: i, text }))
    : [{ values: block, key: "text", text: block.text }]);
  const markers = entries.filter(entry => entry.text.includes(EQUATION_PLACEHOLDER));
  if (markers.length !== 1 || markers[0].text.split(EQUATION_PLACEHOLDER).length !== 2) return false;
  const { values, key, text } = markers[0];
  values[key] = text.replace(EQUATION_PLACEHOLDER, restored);
  document.hasFormulas = true;
  return true;
}
