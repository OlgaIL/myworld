import { layoutWords, linesOf } from "./tableLayout.js";

function lineText(words) {
  let text = words.map(word => word.text).join(" ");
  return text.replace(/\s+([,.;:%)])/gu, "$1").replace(/\(\s+/gu, "(")
    .replace(/\s*\/\s*/gu, "/").trim();
}

function cellText(lines) {
  return lines.filter(Boolean).join("\n").replace(/(\p{L})-\n(?=\p{Ll})/gu, "$1");
}

const valueWithUnit = /^[<>≤≥]?\s*\d+(?:[.,]\d+)?\s+\p{L}[\p{L}\s/²³]+$/u;
const seeComment = /^(?:[cс][mм][.,]?\s*)[kк][oо][mм][mм]\.?$/iu;

// Two aligned fields with short primary labels and one value per row. Reference
// ranges and wrapped notes are carried within the columns of the current row.
export function findBorderlessValueTable(layout) {
  const width = layout?.width;
  if (!width || !Array.isArray(layout.textAnnotations) || layout.textAnnotations.length > 1500) return null;
  const lines = linesOf(layoutWords(layout.textAnnotations));
  const anchors = [];
  for (const [index, line] of lines.entries()) {
    const words = line.words;
    if (words[0].left > width * 0.12 || words.at(-1).right < width * 0.88) continue;
    const split = words.findIndex((word, i) => i > 0 && word.left >= width * 0.64
      && word.left - words[i - 1].right >= width * 0.075);
    if (split < 1 || split > 8) continue;
    const label = lineText(words.slice(0, split));
    const value = lineText(words.slice(split));
    if (label.length > 70 || !/^\p{L}/u.test(label) || /[,;:]|\s\d+(?:\s|$)/u.test(label)) continue;
    if (valueWithUnit.test(value) || (label.length <= 45 && split <= 3 && seeComment.test(value))) {
      anchors.push({ index, left: words[0].left, right: words.at(-1).right, label, value });
    }
  }
  if (anchors.length < 5 || anchors.length > 40
    || anchors.filter(anchor => valueWithUnit.test(anchor.value)).length < anchors.length * 0.8
    || anchors.some(anchor => Math.abs(anchor.right - anchors[0].right) > width * 0.025
      || Math.abs(anchor.left - anchors[0].left) > width * 0.025)) return null;

  const last = anchors.at(-1).index;
  // Keep the remaining right-aligned reference line, and leave the rest of the
  // page as prose outside the table.
  const following = lines[last + 1];
  const end = following && following.words[0].left > width * 0.64
    && following.words.at(-1).right >= width * 0.88
    && following.y - lines[last].y <= 2 * lines[last].height ? last + 2 : last + 1;
  const rows = anchors.map((anchor, i) => {
    const left = [anchor.label], right = [anchor.value];
    for (const line of lines.slice(anchor.index + 1, anchors[i + 1]?.index ?? end)) {
      const words = line.words;
      if (words[0].left > width * 0.64 && words.at(-1).right > width * 0.88) {
        right.push(lineText(words));
        continue;
      }
      const split = words.findIndex((word, j) => j > 0 && word.left > width * 0.68
        && word.left - words[j - 1].right > width * 0.035 && words.at(-1).right > width * 0.88);
      left.push(lineText(split > 0 ? words.slice(0, split) : words));
      if (split > 0) right.push(lineText(words.slice(split)));
    }
    return [cellText(left), cellText(right)];
  });
  return {
    headers: ["Показатель", "Результат"],
    rows,
    before: cellText(lines.slice(0, anchors[0].index).map(line => lineText(line.words))),
    after: cellText(lines.slice(end).map(line => lineText(line.words)))
  };
}

export function hasAlignedShortValueRows(layout) {
  const width = layout?.width;
  if (!width || !Array.isArray(layout.textAnnotations) || layout.textAnnotations.length > 1500) return false;
  const candidates = [];
  for (const { y, words } of linesOf(layoutWords(layout.textAnnotations))) {
    const split = words.findIndex((word, i) => i > 0 && word.left >= width * 0.68
      && word.left - words[i - 1].right >= width * 0.11);
    if (split < 1 || words[0].left > width * 0.12 || !words.slice(0, split).some(word => /\p{L}{3}/u.test(word.text))) continue;
    const values = words.slice(split);
    if (values.length > 3 || values.some(word => word.text.length > 4)) continue;
    candidates.push({ y, x: values[0].x, numeric: values.some(word => /^\d{1,3}$/u.test(word.text)) });
  }
  return candidates.some(candidate => {
    const aligned = candidates.filter(other => Math.abs(candidate.x - other.x) < width * 0.025);
    if (aligned.length < 5) return false;
    const gaps = aligned.slice(1).map((row, i) => row.y - aligned[i].y).sort((a, b) => a - b);
    const typicalGap = gaps[Math.floor(gaps.length / 2)];
    let rows = 0, numeric = 0;
    for (const [i, row] of aligned.entries()) {
      if (i && row.y - aligned[i - 1].y > typicalGap * 2.25) rows = numeric = 0;
      rows++;
      numeric += Number(row.numeric);
      if (rows >= 5 && numeric >= 4 && numeric / rows >= 0.6) return true;
    }
    return false;
  });
}

export function hasBorderlessTableEvidence(layout) {
  return Boolean(findBorderlessValueTable(layout) || hasAlignedShortValueRows(layout));
}
