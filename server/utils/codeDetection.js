import { isDocumentLink } from "./documentLinkDetection.js";
import { hasPrintedTrigonometry } from "./formulaDetection.js";

const codeLabel = /^\s*(?:(?:игровой|промо|резервный)\s+код|код(?:\s+(?:игры|активации|доступа|настройки|приглашения))?|promo code|(?:game|access|invite|setup|activation) code|code|pin|id)(?:\s*[:=]\s*|\s+)(\S+)\s*$/iu;
const labelOnly = /^\s*(?:коды?\s*(?:игры|активации|доступа|настройки|приглашения)?|(?:game |access |invite |setup |activation )?codes?|pin|id)\s*:?\s*$/iu;
const shortShape = /^[\p{L}\p{N}][\p{L}\p{N}_.:/+#=\-]{0,62}[\p{L}\p{N}+#=]$/u;
const standaloneShape = /^(?=[A-Za-z0-9_-]{6,32}$)(?=.*[A-Z])(?=.*\d)(?=.*[A-Za-z].*[A-Za-z])[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/u;
const strongSyntax = /^(?:(?:const|let|var|def|function|class|import|from|export|public|private|return|for|while|if|else|elif|try|except|print)\b.*(?:[(){};:=]|\bimport\b)|(?:#include|#!\/)|<\/?[a-z][\w-]*(?:\s+[^<>]+)?>|[\w$.]+\([^)]*\)\s*[;{:]?$)|(?:=>|===|!==|\+=|\?\?|::)|[\w.)\]]\s*=\s*[^=]/u;
const weakSyntax = /^(?:[{}\])]+[;,]?|\/\/.*|#\s+.*|(?:return|raise|yield)\s+.+|pass|continue|break)$/u;
const labelledValue = value => shortShape.test(value) && (/\d/u.test(value) || /[A-Z]{4}/u.test(value));
const pythonStart = /^(?:(?:async\s+)?def\s+\w+\s*\(|\w+(?:\s*,\s*\w+)*\s*=\s*[\w.]+\s*\()/u;
const pythonBlock = /^(?:for|while|if|elif|else)\b.*:\s*$/u;
const luaStart = /^local\s+\w+\s*=/u;
const luaEnd = /^end\)?$/u;
const luaStatement = /^(?:local\s+\w+\s*=|[\w. ]+\s*:\s*\w+\(.*\)|(?:if|elseif)\s+.+\s+then|(?:for|while)\s+.+\s+do|else)$/u;
const codeFragment = /^(?:[\d\s+*/=()[\],:-]+|\w+\s+(?:True|False|None)|\w+\):|\w+\[.*\](?:\s*,\s*\w+\[.*\])?)$/u;

function locateWords(lines, annotations) {
  const source = lines.join("").replace(/\s/gu, "");
  const words = annotations.slice(1).map(({ description, boundingPoly }) => ({
    value: description.replace(/\s/gu, ""), vertices: boundingPoly.vertices
  }));
  if (!words.length || words.map(({ value }) => value).join("") !== source) return;
  const lineBoxes = [];
  let wordIndex = 0, wordOffset = 0, lineOffset = 0;
  for (const line of lines) {
    const end = lineOffset + line.replace(/\s/gu, "").length;
    const boxes = [];
    while (wordIndex < words.length && wordOffset < end) {
      const { value, vertices } = words[wordIndex++];
      if (value && wordOffset + value.length <= end && vertices.length === 4) {
        const x = vertices.map(point => point.x), y = vertices.map(point => point.y);
        const box = { left: Math.min(...x), right: Math.max(...x), top: Math.min(...y), bottom: Math.max(...y) };
        if (box.left >= 0 && box.top >= 0 && box.right > box.left && box.bottom > box.top) {
          boxes.push({ ...box, characters: [...value].length });
        }
      }
      wordOffset += value.length;
    }
    lineOffset = end;
    lineBoxes.push(boxes);
  }
  return lineBoxes;
}

export function hasCodeLineGeometry(lines, boxes) {
  let previousTop = -1;
  return lines.every((line, index) => {
    if (!line.trim()) return true;
    const [first, ...rest] = boxes[index];
    if (!first || first.top <= previousTop || rest.some(box => box.top >= first.bottom || box.bottom <= first.top)) return false;
    previousTop = first.top;
    return true;
  });
}

function sharesOcrRow(box, adjacent) {
  return Boolean(box && adjacent && box.top < adjacent.bottom && adjacent.top < box.bottom
    && (box.left >= adjacent.right || adjacent.left >= box.right));
}

function findFragmentedProgram(lines, boxes, trimmed, regions, syntax, short) {
  const start = trimmed.findIndex(Boolean);
  if (start < 0 || !regions.length || regions[0].start !== start
    || regions.some(region => region.kind !== "program") || short.some(item => item?.labelled)) return null;
  const python = pythonStart.test(trimmed[start]) && trimmed.some(line => pythonBlock.test(line));
  const lua = luaStart.test(trimmed[start]) && luaEnd.test(trimmed.findLast(Boolean));
  if (!python && !lua) return null;
  if (regions.length === 1 && hasCodeLineGeometry(lines, boxes)) return null;
  const includesAllLines = trimmed.every((line, index) => {
    if (!line || syntax[index] || line.startsWith("#") || codeFragment.test(line)) return true;
    if (lua && (luaEnd.test(line) || luaStatement.test(line))) return true;
    return /^[\w.]+$/u.test(line) && (
      sharesOcrRow(boxes[index][0], boxes[index - 1]?.at(-1))
      || sharesOcrRow(boxes[index][0], boxes[index + 1]?.[0])
    );
  });
  return includesAllLines ? { kind: "program", start, end: lines.length,
    confidence: "high", fragmented: true } : null;
}

export function detectCodeRegions(layout) {
  if (!layout?.rawText || layout.rawText.length > 24000) return null;
  const lines = layout.rawText.split(/\r\n|\n|\r/u);
  if (lines.length > 600) return null;
  const boxes = locateWords(lines, layout.textAnnotations) || lines.map(() => []);
  const trimmed = lines.map(line => line.trim());
  const nonEmptyLines = trimmed.filter(Boolean).length;
  let inLabelledGroup = false;
  const short = trimmed.map((line, index) => {
    const labelled = line.match(codeLabel)?.[1];
    if (labelled && labelledValue(labelled)) {
      return { value: labelled, labelled: true, offset: lines[index].lastIndexOf(labelled) };
    }
    if (inLabelledGroup && labelledValue(line)) {
      return { value: line, labelled: true, offset: lines[index].indexOf(line) };
    }
    if (line) inLabelledGroup = labelOnly.test(line);
    if (standaloneShape.test(line)) return { value: line, labelled: false, offset: lines[index].indexOf(line) };
    return null;
  });
  const syntax = trimmed.map((line, index) => short[index]?.labelled
    || hasPrintedTrigonometry(line)
    || (/[/#?]/u.test(line) && isDocumentLink(line)) ? "" :
    strongSyntax.test(line) ? "strong" : weakSyntax.test(line) ? "weak" : "");
  const regions = [];
  for (let start = 0; start < lines.length; start++) {
    if (syntax[start]) {
      let end = start, strong = 0, count = 0;
      while (end < lines.length && (syntax[end] || (!trimmed[end] && syntax[end + 1]))) {
        strong += Number(syntax[end] === "strong");
        count += Number(Boolean(syntax[end]));
        end++;
      }
      const explicit = /^(?:const |let |var |def |function |class |import |export |#include|#!\/)|[;{}]$/u.test(trimmed[start]);
      if (strong >= 2 || (strong === 1 && (count >= 2 || explicit))) {
        const aligned = hasCodeLineGeometry(lines.slice(start, end), boxes.slice(start, end));
        regions.push({ kind: "program", start, end, confidence: strong >= 2 && aligned ? "high" : "suspected" });
        start = end - 1;
        continue;
      }
    }
    if (!short[start]) continue;
    let end = start + 1;
    while (short[end]) end++;
    const candidates = short.slice(start, end);
    const labelled = candidates.some(item => item.labelled) || labelOnly.test(trimmed[start - 1] || "");
    if (labelled || candidates.length >= 2 || (candidates[0].value.length >= 8 && nonEmptyLines === 1)) {
      const aligned = hasCodeLineGeometry(lines.slice(start, end), boxes.slice(start, end));
      regions.push({ kind: "short", start, end, candidates,
        confidence: labelled && aligned ? "high" : "suspected" });
      start = end - 1;
    }
  }
  const fragmented = findFragmentedProgram(lines, boxes, trimmed, regions, syntax, short);
  if (fragmented) return { lines, boxes, regions: [fragmented], codeOnly: true };
  if (!regions.length || regions.length > 8) return null;
  const codeOnly = lines.every((line, index) => !line.trim() || regions.some(region =>
    (index >= region.start && index < region.end) ||
    (region.kind === "short" && index === region.start - 1 && labelOnly.test(line))));
  return { lines, boxes, regions, codeOnly };
}
