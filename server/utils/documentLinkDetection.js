const host = String.raw`(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:[\p{L}]{2,63}|xn--[a-z0-9-]+)`;
const bareHost = new RegExp(`^${host}(?=[.:/?#]|$)`, "iu");
const start = new RegExp(String.raw`(?<![\p{L}\p{N}_@./-])(?:https?:\/\/|www\.|${host}(?=[:/?#]|[^\p{L}\p{N}.@-]|\.(?:\s|$)|$))`, "giu");
const bareSuffix = /\.(?:com|org|net|edu|gov|info|biz|io|ai|co|me|app|dev|pro|ru|рф|su|by|kz|ua|uz|tr|de|fr|uk|eu|us|xyz|online|site|cloud|link|xn--[a-z0-9-]+)$/iu;
const pathStart = /[/#?&=%]/u;
const looksLikeContinuation = /^(?:[/#?&=%]|[\w.%~+-]+[/#?&=_%-])/u;
const lookalikes = /[O0Il1ОоІӀ]/gu;
const proseEnd = /[.,;:!?…]+$/u;
const token = /^[^\s<>"«»“”`]+/u;

export function isDocumentLink(value) {
  if (typeof value !== "string" || !value || value.length > 2048 || /[\s\p{Cc}<>\\"«»“”]/u.test(value)) return false;
  const explicit = /^https?:\/\//iu.test(value);
  if (!explicit && !bareHost.test(value)) return false;
  try {
    const url = new URL(explicit ? value : `https://${value}`);
    return url.hostname.includes(".") && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isBareCandidate(value) {
  if (/^(?:https?:\/\/|www\.)/iu.test(value)) return true;
  return bareSuffix.test(value.split(/[:/?#]/u)[0].replace(proseEnd, "")) || /[/?#]/u.test(value);
}

function locateWords(lines, annotations) {
  const source = lines.join("").replace(/\s/gu, "");
  const words = annotations.slice(1).map(word => ({
    value: String(word?.description || "").replace(/\s/gu, ""), points: word?.boundingPoly?.vertices
  })).filter(word => word.value);
  if (words.map(word => word.value).join("") !== source) return lines.map(() => []);
  let wordIndex = 0, offset = 0;
  return lines.map(line => {
    const positions = Array.from(line.matchAll(/\S/gu)).flatMap(match =>
      Array.from({ length: match[0].length }, (_, index) => match.index + index));
    const end = offset + positions.length;
    const boxes = [];
    for (let cursor = offset; cursor < end && wordIndex < words.length;) {
      const { value, points } = words[wordIndex++];
      const from = positions[cursor - offset];
      cursor += value.length;
      const to = positions[cursor - offset - 1] + 1;
      if (!Number.isFinite(to) || points?.length !== 4 || !points.every(point =>
        Number.isFinite(point?.x) && Number.isFinite(point?.y))) continue;
      const xs = points.map(point => point.x), ys = points.map(point => point.y);
      const box = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
      if (box.left >= 0 && box.top >= 0 && box.right > box.left && box.bottom > box.top) {
        boxes.push({ ...box, from, to });
      }
    }
    offset = end;
    return boxes;
  });
}

function trimBoundary(value, before, after) {
  let text = value;
  let ambiguous = false;
  const pairs = [["(", ")"], ["[", "]"], ["{", "}"]];
  const removeWrapper = () => {
    for (const [open, close] of pairs) {
      if (text.endsWith(close) && before.trimEnd().endsWith(open)
          && text.split(close).length > text.split(open).length) {
        text = text.slice(0, -1);
        return true;
      }
    }
    return false;
  };
  const punctuation = text.match(proseEnd)?.[0];
  if (punctuation) {
    const without = text.slice(0, -punctuation.length);
    const wrapped = pairs.some(([open, close]) => before.trimEnd().endsWith(open)
      && without.endsWith(close) && without.split(close).length > without.split(open).length);
    if (wrapped || (/^[.,;]$/u.test(punctuation) && /^\s+\p{L}/u.test(after)) || !isDocumentLink(text)) text = without;
    else ambiguous = true;
  }
  removeWrapper();
  if (text.endsWith("'") && before.endsWith("'")) text = text.slice(0, -1);
  return { text, ambiguous };
}

function nearOnSameLine(box, next) {
  if (!box || !next) return false;
  const height = Math.min(box.bottom - box.top, next.bottom - next.top);
  return Math.abs(box.top - next.top) <= height * 0.6
    && next.left - box.right <= height * 0.25 && next.left >= box.left;
}

function nearbyRows(last, next, lineStart) {
  if (!last || !next || !lineStart) return false;
  const height = Math.max(last.bottom - last.top, next.bottom - next.top);
  const gap = next.top - last.bottom;
  return gap >= -height * 0.35 && gap <= height
    && Math.abs(next.left - lineStart.left) <= height * 1.8
    && next.left < last.right;
}

export function detectDocumentLinks(layout) {
  const source = layout?.rawText;
  if (!source || source.length > 24000 || !Array.isArray(layout.textAnnotations)) return null;
  const lines = source.split(/\r\n|\n|\r/u);
  if (lines.length > 600) return null;
  const matches = lines.map(line => [...line.matchAll(start)]);
  if (!matches.some(row => row.length)) return null;
  const boxes = locateWords(lines, layout.textAnnotations);
  const links = [];
  for (const [row, line] of lines.entries()) {
    let consumed = 0;
    for (const match of matches[row]) {
      const from = match.index;
      if (from < consumed) continue;
      let raw = line.slice(from).match(token)?.[0] || "";
      let end = from + raw.length;
      let lastRow = row;
      let alternate;
      let needs = "";
      const joins = [];
      let segmentEnd = end;
      const relevant = () => boxes[row].filter(box => box.to > from && box.from < segmentEnd);
      // Google can introduce whitespace between URL tokens. Use the horizontal gap and URL punctuation.
      for (let count = 0; count < 8; count++) {
        const remainder = line.slice(end);
        const nextToken = remainder.match(/^([ \t]+)([^\s<>"«»“”`]+)/u);
        if (!nextToken || !relevant().length) break;
        const [, spaces, suffix] = nextToken;
        if ((isDocumentLink(raw) && [...suffix.matchAll(start)].some(item => item.index === 0))
            || !(pathStart.test(suffix[0]) || /(?:[/?#&=%]|:\/\/)$/u.test(raw))) break;
        const nextBox = boxes[row].find(box => box.from === end + spaces.length);
        if (!nearOnSameLine(relevant().at(-1), nextBox)) break;
        joins.push(raw.length);
        raw += suffix;
        end += spaces.length + suffix.length;
        segmentEnd = end;
        needs = "image";
      }
      const original = trimBoundary(raw, line.slice(0, from), line.slice(end));
      let candidate = original;
      const segments = [...relevant()];
      // A new address on the next line is independent even if the rows align.
      const nextLine = lines[row + 1] || "";
      const nextPart = nextLine.trimStart().match(token)?.[0] || "";
      const nextFrom = nextLine.length - nextLine.trimStart().length;
      const nextBoxes = boxes[row + 1]?.filter(box => box.from < nextFrom + nextPart.length) || [];
      const body = raw.replace(/^https?:\/\//iu, "");
      const continuation = pathStart.test(nextPart[0] || "") && /[?#/]/u.test(raw)
        || /[-/%=&]$/u.test(raw) && /^[a-z\d]/iu.test(nextPart)
        || /[/?#]/u.test(body) && looksLikeContinuation.test(nextPart)
        || body.length >= 40 && /^[a-z\d]{4,}$/iu.test(nextPart) && nextPart === nextLine.trim();
      if (nextPart.length > 1 && !line.slice(end).trim() && !matches[row + 1].some(item => item.index === nextFrom)
          && continuation && nearbyRows(segments.at(-1), nextBoxes[0], boxes[row][0])) {
        const joined = trimBoundary(raw + nextPart, line.slice(0, from), nextLine.trimStart().slice(nextPart.length));
        if (isDocumentLink(joined.text)) {
          lastRow++;
          segments.push(...nextBoxes);
          alternate = original.text;
          candidate = joined;
          joins.push(raw.length);
          needs ||= "text";
        }
      }
      consumed = end;
      if (!isDocumentLink(candidate.text) || !isBareCandidate(candidate.text)) continue;
      const offsets = [...candidate.text.matchAll(lookalikes)].flatMap(match => {
        const group = /[O0Оо]/u.test(match[0]) ? /[O0Оо]/u : /[Il1ІӀ]/u;
        const neighbors = candidate.text.slice(Math.max(0, match.index - 1), match.index)
          + candidate.text.slice(match.index + 1, match.index + 2);
        return group.test(neighbors.replaceAll(match[0], "")) ? [match.index] : [];
      });
      if (!segments.length || candidate.ambiguous || offsets.length || /%(?![\da-f]{2})/iu.test(candidate.text)) needs = "image";
      offsets.push(...joins.filter(index => index < candidate.text.length));
      if (candidate.ambiguous) offsets.push(candidate.text.length - 1);
      links.push({ text: candidate.text, alternate, offsets, needs, row, lastRow,
        boxes: segments.map(({ left, top, right, bottom }) => ({ left, top, right, bottom })) });
      if (links.length >= 24) return { lines, boxes, links };
    }
  }
  return links.length ? { lines, boxes, links } : null;
}
