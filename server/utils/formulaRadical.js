import sharp from "sharp";

const twins = { "а": "a", "с": "c", "е": "e", "о": "o", "р": "p", "х": "x" };
const latin = value => value.replace(/[асеорх]/gu, char => twins[char]);
const key = value => latin(value).replace(/\s/gu, "").replace(/[×·•⋅]/gu, "*").replace(/−/gu, "-");

function hasRootBar({ data, info }, first, last, next) {
  const height = first.bottom - first.top;
  const left = Math.max(0, Math.floor(first.left - height * 0.1));
  const right = Math.min(info.width, Math.ceil((next?.left ?? last.right) + height * 0.6));
  const top = Math.max(0, Math.floor(first.top - height * 0.55));
  const bottom = Math.min(info.height, Math.ceil(first.top + height * 0.15));
  for (let y = top; y < bottom; y++) {
    let start = -1;
    for (let x = left; x <= right; x++) {
      if (x < right && data[y * info.width + x] < 130) {
        if (start < 0) start = x;
      } else if (start >= 0) {
        if (start <= first.right && x >= last.right - height * 0.12
          && x <= (next?.left ?? last.right) + height * 0.18
          && x - start >= height * 2) return true;
        start = -1;
      }
    }
  }
  return false;
}

function verifiedRadical(item, candidate, pixels) {
  const match = item.text.match(/^([A-Za-z]\s*=\s*)√([^=;]+?)(\s*(?:=\s*\d+(?:[.,]\d+)?)?\s*[;.]?)$/u);
  if (!match) return item;
  const [, prefix, rawBody, suffix] = match;
  const first = candidate.words.find(word => word.text.startsWith("√"));
  if (!first) return item;
  const midpoint = (first.top + first.bottom) / 2;
  const line = candidate.words.filter(word => word.left >= first.left && word.top <= midpoint && word.bottom >= midpoint)
    .sort((a, b) => a.left - b.left);
  const end = line.findIndex(word => /^[=;]$/u.test(word.text));
  const underRoot = end < 0 ? line : line.slice(0, end);
  if (underRoot.length < 3) return item;
  const reference = key(underRoot.map(word => word.text).join("").slice(1));
  const body = rawBody.trim();
  const grouped = body.startsWith("(") && body.endsWith(")");
  const plainBody = key(body) !== reference && grouped ? body.slice(1, -1) : body;
  if (key(plainBody) !== reference || !/^[a-z\d\s()+*.,-]+$/iu.test(key(plainBody))
    || !hasRootBar(pixels, first, underRoot.at(-1), line[end])) return item;
  const radicand = latin(plainBody).replace(/[×·•⋅*]/gu, "\\times ").replace(/−/gu, "-");
  return { ...item, text: `${prefix}√(${plainBody})${suffix}`, latex: `${prefix}\\sqrt{${radicand}}${suffix}` };
}

export async function verifyFormulaRadicals(items, candidates, image) {
  const roots = candidates.filter(candidate => candidate.type === "math" && candidate.ocr.includes("√"));
  if (!roots.length || !items.some(item => item.type === "math" && !item.uncertain && item.text.includes("√"))) return items;
  const pixels = await sharp(image).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
  const byId = new Map(roots.map(candidate => [candidate.id, candidate]));
  return items.map(item => item.type === "math" && !item.uncertain && byId.has(item.id)
    ? verifiedRadical(item, byId.get(item.id), pixels) : item);
}
