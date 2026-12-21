import { reconstructGoogleOcrLines } from "./googleOcrLayout.js";
import { uprightFormulaLayout } from "./formulaOrientation.js";
import { layoutWords, tableTextKey } from "./tableLayout.js";

export function mayContainClippedSpread(text) {
  return /^\s*\d+\s+(?:из|of)\s+\d+\s*$/imu.test(text || "");
}

export function readablePageOfSpread(layout) {
  if (!mayContainClippedSpread(layout?.text) || !layout.width || !layout.height
    || !layout.textAnnotations?.length || layout.textAnnotations.length > 2000) return null;
  const { layout: { width, textAnnotations: annotations } } = uprightFormulaLayout(layout);
  const words = layoutWords(annotations).sort((a, b) => a.left - b.left);
  const bands = [];
  for (const word of words) {
    const last = bands.at(-1);
    if (!last || word.left - last.right > width * 0.055) {
      bands.push({ left: word.left, right: word.right, words: [word] });
    } else {
      last.right = Math.max(last.right, word.right);
      last.words.push(word);
    }
  }
  const span = band => band.right - band.left;
  const [main, ...sides] = bands.filter(band => band.words.length >= 8).sort((a, b) => span(b) - span(a));
  if (!main || !sides.length || span(main) < width * 0.34 || main.words.length < 25
    || sides.some(side => span(side) > span(main) * 0.6)
    || !sides.some(side => side.left <= width * 0.05 || side.right >= width * 0.9)) return null;
  const text = reconstructGoogleOcrLines([annotations[0], ...main.words.map(word => annotations[word.index])]);
  return text.split("\n").length >= 5 ? text.replace(/^(?=\p{Ll})/u, "…") : null;
}

export function keepReadablePage(content, source) {
  const known = new Set((source.match(/\p{L}{3,}/gu) || []).map(tableTextKey));
  const grounded = text => {
    const words = (text.match(/\p{L}{3,}/gu) || []).map(tableTextKey);
    if (!words.length) return source.split("\n").some(line => tableTextKey(line) === tableTextKey(text));
    return words.filter(word => known.has(word)).length >= Math.ceil(words.length * 0.72);
  };
  const blocks = (content?.blocks || []).flatMap(block => {
    if (block.type !== "list") return grounded(block.text || "") ? [block] : [];
    const items = block.items.filter(grounded);
    if (items.length === block.items.length) return [block];
    return items.length && block.ordered ? [] : items.length ? [{ ...block, items }] : [];
  });
  if (!blocks.length) return { blocks: source.split("\n").filter(Boolean).map(text => ({ type: "paragraph", text })) };
  const [first, ...rest] = blocks;
  if (source.startsWith("…") && first.type === "paragraph" && !first.text.startsWith("…")) {
    const sourceStart = tableTextKey(source.split("\n")[0]).slice(0, 12);
    const firstLine = first.text.replace(/^\p{L}{1,2}\s+/u, "");
    if (tableTextKey(firstLine).startsWith(sourceStart)) return { blocks: [{ ...first, text: `…${firstLine}` }, ...rest] };
    if (tableTextKey(first.text).startsWith(sourceStart)) return { blocks: [{ ...first, text: `…${first.text}` }, ...rest] };
  }
  return blocks.length === content.blocks.length && blocks.every((block, i) => block === content.blocks[i])
    ? content : { ...content, blocks };
}

const detachedNumbers = /^\s*\d{1,3}[.)][\t ]*\r?\n[\t ]*\d{1,3}[.)][\t ]*\r?$/mu;
const answerLabel = /\((?:Ответ|Answer)\s*:\s*[A-DА-Д]\s*\)/iu;

export function mayHaveDetachedQuizNumbers(text) {
  return detachedNumbers.test(text || "") && answerLabel.test(text);
}

function tidyQuizLine(text) {
  return text.replace(/\s+([.)»])/gu, "$1").replace(/([«(])\s+/gu, "$1")
    .replace(/(?<=\p{L}) ([-−–]) (?=\p{L})/gu, "$1").trim();
}

export function restoreNumberedQuiz(content, layout) {
  if (!mayHaveDetachedQuizNumbers(layout?.text) || !layout.textAnnotations?.length
    || layout.textAnnotations.length > 2000) return content;
  const lines = reconstructGoogleOcrLines(layout.textAnnotations).split("\n").map(tidyQuizLine);
  const start = lines.findIndex(line => /^\d{1,3}[.)]\s+\p{L}/u.test(line));
  if (start < 1) return content;
  const items = [];
  let first = 0;
  for (const line of lines.slice(start)) {
    const question = /^(\d{1,3})[.)]\s+(\p{L}.*)$/u.exec(line);
    if (!question) {
      items[items.length - 1] += ` ${line}`;
      continue;
    }
    if (!items.length) first = Number(question[1]);
    if (Number(question[1]) !== first + items.length) return content;
    items.push(question[2]);
  }
  if (items.length < 3 || !items.every(item => answerLabel.test(item)
    && (item.match(/(?:^|\s)[A-DА-Д]\)\s+/gu)?.length || 0) >= 3)) return content;
  if (content?.blocks?.some(block => block.type === "list" && block.ordered && (block.start || 1) === first
    && block.items.length === items.length && block.items.every(item => answerLabel.test(item)))) return content;
  return { blocks: [
    { type: "heading", text: lines.slice(0, start).join("\n") },
    { type: "list", ordered: true, start: first, items }
  ] };
}
