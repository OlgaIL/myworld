import { reconstructGoogleOcrLines } from "./googleOcrLayout.js";
import { layoutWords } from "./tableLayout.js";

const digits = (value) => value.replace(/\D/gu, "");
const arithmeticOperator = /[+−–—\-:×xх*·∙•⋅÷/]/iu;

function isUnsolvedExpression(value) {
  if (!/^[-+−–—\d\s.,:×xх*·∙•⋅÷/()[\]]+=\s*$/iu.test(value)
    || !/\d/u.test(value) || !arithmeticOperator.test(value)) return false;
  const brackets = [];
  for (const character of value) {
    if (character === "(" || character === "[") brackets.push(character);
    if (character === ")" && brackets.pop() !== "(") return false;
    if (character === "]" && brackets.pop() !== "[") return false;
  }
  return brackets.length === 0;
}

// Narrow preview for printed, multicolumn sheets of numbered arithmetic.
// The general OCR route handles layouts without sufficiently clear source anchors.
export function detectNumberedWorksheet(layout) {
  if (!layout?.width || !Array.isArray(layout.textAnnotations)
    || layout.textAnnotations.length > 3000) return null;

  const words = layoutWords(layout.textAnnotations);
  const columns = [];
  for (const word of words) {
    const marker = /^(\d{1,4})\.([-+−–—\d\s.,:×xх*·∙•⋅÷/()[\]=]*)$/iu.exec(word.text);
    if (!marker) continue;
    const anchor = { ...word, number: Number(marker[1]), suffix: marker[2] };
    const tolerance = word.height * 0.25;
    const column = columns.find(group => Math.abs(group.left - word.left) <= tolerance
      || (!anchor.suffix && group.anchors.some(other => !other.suffix && Math.abs(other.right - word.right) <= tolerance)));
    if (column) {
      column.left = Math.min(column.left, word.left);
      column.anchors.push(anchor);
    }
    else columns.push({ left: word.left, anchors: [anchor] });
  }
  const aligned = columns.filter(column => column.anchors.length >= 5).sort((a, b) => a.left - b.left);
  if (aligned.length !== 2) return null;
  const anchors = aligned.flatMap(column => column.anchors);
  if (anchors.length > 100) return null;
  const numbers = anchors.map(anchor => anchor.number).sort((a, b) => a - b);
  if (!numbers[0] || numbers.some((number, i) => number !== numbers[0] + i)) return null;
  const markerIndexes = new Set(anchors.map(anchor => anchor.index));

  const groups = [];
  for (const [index, column] of aligned.entries()) {
    const ordered = column.anchors.sort((a, b) => a.y - b.y);
    const gaps = ordered.slice(1).map((word, i) => word.y - ordered[i].y).sort((a, b) => a - b);
    const spacing = gaps[Math.floor(gaps.length / 2)];
    const right = aligned[index + 1]?.left ?? layout.width;
    for (const [i, anchor] of ordered.entries()) {
      const previous = ordered[i - 1];
      if (!previous || previous.number + 1 !== anchor.number || anchor.y - previous.y > spacing * 1.65) {
        groups.push({ start: anchor.number, top: anchor.top, bottom: anchor.bottom, rows: [] });
      }
      const nearby = words.filter(word => !markerIndexes.has(word.index) && word.left >= anchor.right - 1
        && word.x < right && Math.abs(word.y - anchor.y) <= spacing * 0.36).sort((a, b) => a.left - b.left);
      const ocr = [anchor.suffix, ...nearby.map(word => word.text)].join(" ");
      const group = groups.at(-1);
      group.bottom = Math.max(group.bottom, anchor.bottom, ...nearby.map(word => word.bottom));
      group.rows.push({ number: anchor.number, ocr, digits: digits(ocr) });
    }
  }
  if (groups.length > 20 || groups.some(group => group.rows.length < 2)) return null;
  const mathRows = groups.flatMap(group => group.rows).filter(row => /=/u.test(row.ocr)
    && arithmeticOperator.test(row.ocr) && row.digits.length >= 2);
  if (mathRows.length < anchors.length * 0.8) return null;

  const firstExampleTop = Math.min(...groups.map(group => group.top));
  const lastExampleBottom = Math.max(...groups.map(group => group.bottom));
  let crop;
  // Tall screenshots can devote much of the model's resolution to the phone UI.
  if (layout.height && firstExampleTop > layout.height * 0.18) {
    const heights = anchors.map(anchor => anchor.height).sort((a, b) => a - b);
    const padding = heights[Math.floor(heights.length / 2)] * 2;
    const top = Math.max(0, Math.floor(firstExampleTop - padding));
    const bottom = Math.min(layout.height, Math.ceil(lastExampleBottom + padding));
    crop = { left: 0, top, width: layout.width, height: bottom - top };
  }

  const textBetween = (top, bottom) => reconstructGoogleOcrLines([null, ...words
    .filter(word => word.top > top && word.bottom < bottom)
    .map(word => layout.textAnnotations[word.index])]);
  let previousBottom = -Infinity;
  for (const group of groups.sort((a, b) => a.start - b.start)) {
    group.before = group.top > previousBottom ? textBetween(previousBottom, group.top) : "";
    previousBottom = Math.max(previousBottom, group.bottom);
  }
  return { groups, footer: textBetween(previousBottom, Infinity), ...(crop ? { crop } : {}) };
}

export function reconcileNumberedWorksheet(content, worksheet) {
  const lists = content?.blocks?.filter(block => block.type === "list") || [];
  if (lists.length !== worksheet.groups.length || lists.some(block => !block.ordered || block.level
    || block.items.some(item => !isUnsolvedExpression(item)))) return null;

  const matched = new Map();
  const remaining = new Set(lists);
  const digitMatches = (group, block) => block.items.filter((item, i) => group.rows[i].digits
    && digits(item) === group.rows[i].digits).length;
  const agrees = (group, block) => block.items.length === group.rows.length
    && digitMatches(group, block) >= Math.ceil(group.rows.length * 0.75);
  for (const group of worksheet.groups) {
    const candidates = lists.filter(block => block.start === group.start && agrees(group, block));
    if (candidates.length > 1) return null;
    if (candidates.length === 1) {
      matched.set(group, candidates[0]);
      remaining.delete(candidates[0]);
    }
  }
  // Match unnumbered blocks only when there is a unique association in both directions.
  const unresolved = worksheet.groups.filter(group => !matched.has(group));
  for (const group of unresolved) {
    const candidates = [...remaining].filter(block => block.start === undefined && agrees(group, block));
    if (candidates.length !== 1 || unresolved.filter(other => agrees(other, candidates[0])).length !== 1) return null;
    matched.set(group, candidates[0]);
    remaining.delete(candidates[0]);
  }
  if (remaining.size !== 0) return null;

  const blocks = worksheet.groups.flatMap(group => [
    ...(group.before ? [{ type: "paragraph", text: group.before }] : []),
    { type: "list", ordered: true, start: group.start, items: matched.get(group).items }
  ]);
  if (worksheet.footer) blocks.push({ type: "paragraph", text: worksheet.footer });
  return {
    content: { blocks },
    digitDisagreement: worksheet.groups.some(group => digitMatches(group, matched.get(group)) !== group.rows.length)
  };
}
