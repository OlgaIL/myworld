import { getFormattedList } from "./formattedText.js";
import { chemicalCharacterSpellings } from "../../../shared/chemicalNotation.mjs";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

const trailingOperator = /[=+−\-×·•⋅*÷/]\s*$/u;
const reactionArrow = /[→↔⇌⇒⇄=]|->/u;
const mathTwins = ["aа", "cс", "eе", "oо", "pр", "xх", "AА", "CС", "EЕ", "OО", "PР", "XХ"];

function anchorPattern(value, { relaxed = false, chemistry = false, multiline = false } = {}) {
  const chars = [...value.replace(/\s/gu, "")];
  return chars.map((char, index) => {
    const equivalents = chemistry ? chemicalCharacterSpellings(char) : relaxed && mathTwins.find(letters => letters.includes(char));
    const token = equivalents ? `[${escapeRegex(equivalents).replaceAll("-", "\\-")}]` : escapeRegex(char);
    return relaxed && char === ")" && chars[index + 1] === "("
      ? token + "(?:[^\\S\\r\\n]*[×·•⋅*])?" : token;
  }).join(multiline ? "\\s*" : "[^\\S\\r\\n]*");
}
function mathKey(value) {
  return value.normalize("NFKC").replace(/[\s^]/gu, "").replace(/[−–]/gu, "-")
    .replace(/[×·•⋅]/gu, "*").replace(/[÷⁄]/gu, "/");
}

function formulaEnd(text, end, formula) {
  if (formula.type !== "math" || !trailingOperator.test(formula.anchor)) return end;
  const anchorKey = mathKey(formula.anchor);
  const valueKey = mathKey(formula.text);
  const prefixKey = value => value.replace(/[oOоО]/gu, "0");
  if (prefixKey(valueKey) === prefixKey(anchorKey)) return end;
  const remainder = text.slice(end);
  if (!remainder.trim()) return end;
  if (!prefixKey(valueKey).startsWith(prefixKey(anchorKey))) return null;

  const expectedTail = valueKey.slice(anchorKey.length);
  let actualTail = "", length = 0;
  for (const char of remainder) {
    if (char === "\n" || char === "\r") break;
    length += char.length;
    actualTail += mathKey(char);
    if (!expectedTail.startsWith(actualTail)) break;
    if (actualTail === expectedTail) {
      return /^(?:[\p{L}\p{N}_]|\s*[+−\-×·•⋅*÷/=])/u.test(remainder.slice(length)) ? null : end + length;
    }
  }
  return null;
}

export function mergeFormattedFormulas(content, formulas) {
  const locations = [];
  const rendered = new Map();
  const collect = value => {
    const location = { text: String(value ?? ""), replacements: [] };
    locations.push(location);
    return location;
  };
  const blocks = (content?.blocks || []).map(block => {
    if (block.type === "table") return { ...block, headers: block.headers.map(collect),
      rows: block.rows.map(row => row.map(collect)) };
    if (block.type === "list") {
      const { items, ordered, start } = getFormattedList(block);
      return { ...block, ordered, start, items: items.map(collect) };
    }
    if (typeof block.text === "string") return { ...block, text: collect(block.text) };
    return block;
  });
  const changes = [];
  for (const formula of formulas) {
    if (formula.uncertain || !formula.anchor && formula.type !== "chemistry") continue;
    const boundary = formula.type === "math" && trailingOperator.test(formula.anchor) ? "" : "(?![\\p{L}\\p{N}_])";
    const matchAnchor = value => {
      if (!value) return [];
      const pattern = new RegExp(`(?<![\\p{L}\\p{N}_$])${value}${boundary}`, "gu");
      return locations.flatMap(location => [...location.text.matchAll(pattern)].map(match => ({ location, match })));
    };
    const multiline = formula.type === "chemistry" && reactionArrow.test(formula.anchor || formula.text);
    const exact = matchAnchor(anchorPattern(formula.anchor || "", { multiline }));
    let found = exact;
    if (!found.length && formula.type === "chemistry") {
      found = matchAnchor(anchorPattern(formula.text, { multiline }));
      if (!found.length) {
        found = matchAnchor(anchorPattern(formula.anchor || formula.text, { chemistry: true, multiline }));
      }
    } else if (!found.length && formula.type === "math" && formula.anchor.includes("√")) {
      found = matchAnchor(anchorPattern(formula.anchor, { relaxed: true }));
    }
    if (found.length !== 1) continue;
    const { location, match } = found[0];
    const end = formulaEnd(location.text, match.index + match[0].length, formula);
    if (end !== null) changes.push({ location, start: match.index, end, formula });
  }
  for (const change of changes) {
    if (changes.some(other => other !== change && other.location === change.location
      && other.start < change.end && change.start < other.end)) continue;
    change.location.replacements.push(change);
  }
  const inserted = new Set();
  for (const location of locations) {
    if (location.replacements.length === 0) continue;
    let value = "", cursor = 0;
    const parts = [];
    for (const { start, end, formula } of location.replacements.sort((a, b) => a.start - b.start)) {
      const before = location.text.slice(cursor, start);
      parts.push(before, formula);
      value += before + formula.text;
      inserted.add(formula.id);
      cursor = end;
    }
    const after = location.text.slice(cursor);
    parts.push(after);
    rendered.set(location.text, parts);
    location.text = value + after;
  }
  const read = location => location.text;
  return { rendered, inserted, content: !inserted.size ? content : { ...content, blocks: blocks.map(block => {
    if (block.type === "table") return { ...block, headers: block.headers.map(read), rows: block.rows.map(row => row.map(read)) };
    if (block.type === "list") return { ...block, items: block.items.map(read) };
    if (block.text?.replacements) return { ...block, text: read(block.text) };
    return block;
  }) } };
}
