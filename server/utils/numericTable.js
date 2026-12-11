import { layoutWords, linesOf } from "./tableLayout.js";

export const NUMERIC_TABLE_TITLE = "Таблица с числами";
export const UNREADABLE_TEXT_TITLE = "Неразборчивый текст";
export const NO_MEANING_NOTE = "без смысловой нагрузки";

const numericCell = /^[+−-]?\d+(?:[.,]\d+)?%?$/u;
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

// Only rebuild complete numeric grids. Mixed text and irregular grids still use
// the normal table pipeline.
export function findNumericTable(layout) {
  const annotations = layout?.textAnnotations;
  if (!Array.isArray(annotations) || annotations.length < 11 || annotations.length > 1501) return null;
  const words = layoutWords(annotations);
  if (words.length !== annotations.length - 1 || words.some(word => !numericCell.test(word.text))) return null;
  const lines = linesOf(words);
  if (lines.length < 5) return null;
  const columns = lines[0].words.length;
  if (columns < 2 || columns > 12 || lines.some(line => line.words.length !== columns)) return null;

  const height = median(words.map(word => word.height));
  const gaps = lines.slice(1).map((line, index) => line.y - lines[index].y);
  const rowGap = median(gaps);
  if (rowGap < height || gaps.some(gap => gap < rowGap * 0.75 || gap > rowGap * 1.25)) return null;

  const centers = lines[0].words.map((_, col) => median(lines.map(line => line.words[col].x)));
  if (lines.some(line => line.words.some((word, col) => Math.abs(word.x - centers[col]) > height * 0.5
    || (col > 0 && word.left - line.words[col - 1].right < height * 0.75)))) return null;

  return { headers: [], rows: lines.map(line => line.words.map(word => word.text)) };
}
