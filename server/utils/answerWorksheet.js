import sharp from "sharp";
import { layoutWords, linesOf } from "./tableLayout.js";
import { matchesOcrLayout } from "./ocrLayout.js";

const instruction = /\b(?:complete|fill\s+in)\b[\s\S]{0,80}\b(?:sentences|blanks|gaps)\b|(?:дополните предложения|заполните пропуски|вставьте пропущенные)|(?:ergänze[n]? die sätze|complétez les phrases|completa las frases)/iu;
const choiceInstruction = /\b(?:choose|underline|circle|select) the correct (?:option|variant|answer)\b|(?:выберите|подчеркните|обведите) (?:верный|правильный) (?:вариант|ответ)/iu;
const numberMarker = /^(\d{1,3})[.)]$/u;
const joinWords = parts => parts.join(" ").replace(/\s+([,.;:!?%)])/gu, "$1")
  .replace(/\(\s+/gu, "(").replace(/\([^()]+\)/gu, clue => clue.replace(/\s+\/\s+/gu, "/"));

export function isAnswerWorksheet(text) {
  return typeof text === "string" && text.length <= 12000
    && (instruction.test(text) || choiceInstruction.test(text)
      || (hasNumberedItems(text) && (hasRepeatedClues(text) || hasRepeatedChoices(text))));
}

const hasNumberedItems = text => (text.match(/^\s*\d{1,3}[.)]\s+\S/gmu) || []).length >= 2;
const hasRepeatedClues = text => (text.match(/\([\p{L}][\p{L}\p{M} /'’-]{0,34}\)/gu) || []).length >= 2;
const hasRepeatedChoices = text => ["a", "b"].every(letter =>
  (text.match(new RegExp(`(?:^|\\s)${letter}\\)\\s+\\S`, "gimu")) || []).length >= 2);

function blankWidth({ data, info: { width, height, channels } }, left, right, baseline, rowHeight) {
  const start = Math.max(0, Math.ceil(left));
  const end = Math.min(width, Math.floor(right));
  const gap = end - start;
  if (gap < rowHeight * 1.5) return 0;
  let longest = 0;
  for (let y = Math.max(0, Math.floor(baseline - rowHeight * 0.3));
    y < Math.min(height, Math.ceil(baseline + rowHeight * 0.45)); y++) {
    let run = 0;
    for (let x = start; x < end; x++) {
      const offset = (y * width + x) * channels;
      run = Math.max(data[offset], data[offset + 1], data[offset + 2]) < 150 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
  }
  return longest >= Math.max(gap * 0.6, rowHeight * 1.25) ? longest : 0;
}

function outlinedBlanks({ data, info: { width, height, channels } }, line) {
  const rowHeight = Math.max(...line.words.map(word => word.height));
  const runs = [];
  for (let y = Math.max(0, Math.floor(line.y - rowHeight));
    y < Math.min(height, Math.ceil(line.y + rowHeight)); y++) {
    let start = 0;
    for (let x = 0; x <= width; x++) {
      const offset = (y * width + x) * channels;
      if (x < width && data[offset + 2] - data[offset] > 65) continue;
      if (x - start >= rowHeight * 3) runs.push({ left: start, right: x, y });
      start = x + 1;
    }
  }
  // A field has matching horizontal edges separated by about the text height.
  const boxes = [];
  for (const lower of runs) {
    const sameEdges = upper => Math.abs(upper.left - lower.left) <= 3 && Math.abs(upper.right - lower.right) <= 3;
    if (boxes.some(sameEdges)) continue;
    if (runs.some(upper => {
      const fieldHeight = lower.y - upper.y;
      if (!sameEdges(upper) || fieldHeight < rowHeight * 0.65 || fieldHeight > rowHeight * 1.4) return false;
      const middle = Math.floor((upper.y + lower.y) / 2);
      return [0.25, 0.5, 0.75].every(fraction => {
        const x = Math.floor(lower.left + (lower.right - lower.left) * fraction);
        const offset = (middle * width + x) * channels;
        return Math.min(data[offset], data[offset + 1], data[offset + 2]) > 220;
      });
    })) boxes.push(lower);
  }
  return boxes;
}

const blankText = (width, height) => "_".repeat(Math.max(4, Math.min(60, Math.round(width / (height * 0.5)))));

function removeBlankEdgeArtifact({ data, info: { width, channels } }, word) {
  if (!/^I\p{Ll}{2}/u.test(word.text)) return word.text;
  // OCR can attach an I to the next word. An actual I leaves ink above the blank's baseline.
  const right = word.left + Math.ceil(word.height * 0.3);
  for (let y = word.top; y < word.top + word.height * 0.65; y++) {
    for (let x = word.left; x < right; x++) {
      const offset = (y * width + x) * channels;
      if (Math.max(data[offset], data[offset + 1], data[offset + 2]) < 150) return word.text;
    }
  }
  return word.text.slice(1);
}

function readAnswerLine(image, line, words) {
  const boxes = outlinedBlanks(image, line).filter(box =>
    !words.some(word => /\p{L}/u.test(word.text) && word.x > box.left && word.x < box.right));
  if (boxes.length) {
    const tokens = words.flatMap(word => {
      const atBox = boxes.some(box => word.right >= box.left - line.height * 0.65 && word.x < box.right);
      if (atBox && /^[\[_,.]+$/u.test(word.text)) return [];
      return [{ ...word, text: atBox ? word.text.replace(/_+$/u, "") : word.text }];
    });
    tokens.push(...boxes.map(box => ({ ...box, text: blankText(box.right - box.left, line.height) })));
    return tokens.sort((a, b) => a.left - b.left).map(token => token.text);
  }
  const parts = [];
  for (const [index, word] of words.entries()) {
    const previous = words[index - 1];
    if (/^_+$/u.test(word.text) && previous && words[index + 1]
      && blankWidth(image, previous.right, words[index + 1].left, word.bottom, line.height)) continue;
    const preceding = parts.at(-1)?.word;
    const width = preceding && blankWidth(image, preceding.right, word.left,
      (preceding.bottom + word.bottom) / 2, Math.max(preceding.height, word.height));
    if (width && /_+$/u.test(preceding.text)) {
      parts.at(-1).word = { ...preceding, text: preceding.text.replace(/_+$/u, "") };
    }
    parts.push({ word, text: width ? blankText(width, line.height) : null });
  }
  return parts.flatMap(({ word, text }) => text ? [text, removeBlankEdgeArtifact(image, word)] : [word.text]);
}

function readChoices(words) {
  const choices = [];
  for (let index = 0; index < words.length; index++) {
    const text = words[index].text;
    const joined = /^[A-Za-z]$/u.test(text) && words[index + 1]?.text === ")";
    if (joined || /^[A-Za-z]\)$/u.test(text)) {
      const label = text[0];
      const firstLabel = choices[0]?.label || label;
      if (label.charCodeAt(0) !== firstLabel.charCodeAt(0) + choices.length
        || !/^[Aa]$/u.test(firstLabel)) return null;
      choices.push({ label, words: [] });
      if (joined) index++;
    } else {
      if (!choices.length) return null;
      choices.at(-1).words.push(text);
    }
  }
  return choices.length >= 2 && choices.every(choice => choice.words.length)
    ? choices.map(choice => `${choice.label}) ${joinWords(choice.words)}`) : null;
}

function recoverSideBySideChoices(lines, image) {
  const rows = [];
  const introduction = [];
  for (const line of lines) {
    const { words, height } = line;
    const slash = words.findIndex(word => word.text === "/");
    const left = words[slash - 1];
    const right = words[slash + 1];
    const sentence = words.slice(slash + 2);
    if (slash >= 1 && slash <= 2 && right && sentence.length >= 2
      && sentence[0].left - right.right >= height * 0.75
      && /\p{L}/u.test(left.text) && /\p{L}/u.test(right.text)) {
      const optionCenter = words[slash].x;
      const sentenceLeft = sentence[0].left;
      if (rows.length && (Math.abs(optionCenter - rows[0].optionCenter) > height
        || Math.abs(sentenceLeft - rows[0].sentenceLeft) > height)) return null;
      const marker = slash === 2 ? words[0].text.match(/^(\d{1,3})[.)]?$/u) : null;
      const parts = readAnswerLine(image, line, sentence);
      if (!parts.some(part => /^_{4,}$/u.test(part))) return null;
      rows.push({ optionCenter, sentenceLeft, number: marker && Number(marker[1]),
        options: `${left.text} / ${right.text}`, parts });
      continue;
    }
    if (!rows.length) {
      introduction.push(joinWords(words.map(word => word.text)));
      continue;
    }
    const previous = rows.at(-1);
    if (Math.abs(words[0].left - previous.sentenceLeft) > height) return null;
    previous.parts.push(...readAnswerLine(image, line, words));
  }
  if (rows.length < 2 || !choiceInstruction.test(introduction.join(" "))) return null;
  const starts = rows.flatMap(({ number }, index) => number ? [number - index] : []);
  const start = starts[0];
  if (starts.length < Math.ceil(rows.length / 2) || start < 1 || starts.some(number => number !== start)) return null;
  return { blocks: [
    { type: "heading", text: introduction[0] },
    ...(introduction.length > 1 ? [{ type: "paragraph", text: introduction.slice(1).join(" ") }] : []),
    { type: "list", ordered: true, start, items: rows.map(row => `${row.options} — ${joinWords(row.parts)}`) }
  ] };
}

export async function recoverAnswerWorksheet(layout, image) {
  if (!isAnswerWorksheet(layout?.text) || !matchesOcrLayout(layout, image)
    || layout.textAnnotations.length > 1500) return null;
  const lines = linesOf(layoutWords(layout.textAnnotations));
  const firstItem = lines.findIndex(line => numberMarker.test(line.words[0].text)
    && !choiceInstruction.test(joinWords(line.words.map(word => word.text))));
  if (firstItem < 0 && !choiceInstruction.test(layout.text)) return null;
  const pixels = await sharp(image, { limitInputPixels: 16_000_000 })
    .flatten({ background: "white" }).toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  if (choiceInstruction.test(layout.text)) {
    const sideBySide = recoverSideBySideChoices(lines, pixels);
    if (sideBySide) return sideBySide;
  }
  if (firstItem < 0) return null;
  const introduction = lines.slice(0, firstItem).map(line => joinWords(line.words.map(word => word.text)));
  const heading = introduction[0];
  const hasChoices = choiceInstruction.test(introduction.join(" ")) || hasRepeatedChoices(layout.text);
  if (!hasChoices && !instruction.test(introduction.join(" ")) && !hasRepeatedClues(layout.text)) return null;

  const firstMarker = lines[firstItem].words[0];
  const start = Number(firstMarker.text.slice(0, -1));
  const items = [];
  let item;
  for (const line of lines.slice(firstItem)) {
    const [first] = line.words;
    const marker = first.text.match(numberMarker);
    if (marker) {
      if (Number(marker[1]) !== start + items.length
        || Math.abs(first.left - firstMarker.left) > firstMarker.height) return null;
      item = { parts: [], choices: null };
      items.push(item);
    } else if (first.left <= firstMarker.left + firstMarker.height * 0.65) return null;
    const words = marker ? line.words.slice(1) : line.words;
    if (hasChoices && !marker) {
      const choices = readChoices(words);
      if (choices && !item.choices) {
        item.choices = choices;
        continue;
      }
      if (item.choices) return null;
    }
    item.parts.push(...readAnswerLine(pixels, line, words));
  }
  if (items.length < 2 || items.some(item => !item.parts.some(part => /^_{4,}$/u.test(part))
    || (hasChoices && !item.choices))) return null;
  const list = (start, items) => ({ type: "list", ordered: true, start, items });
  return { blocks: [
    ...(heading ? [{ type: "heading", text: heading }] : []),
    ...(introduction.length > 1 ? [{ type: "paragraph", text: introduction.slice(1).join(" ") }] : []),
    ...(hasChoices ? items.flatMap((item, index) => [
      list(start + index, [joinWords(item.parts)]),
      { type: "list", ordered: false, level: 1, items: item.choices }
    ]) : [list(start, items.map(item => joinWords(item.parts)))])
  ] };
}
