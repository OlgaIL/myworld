import { layoutWords, linesOf } from "./tableLayout.js";
import { rotateFormulaBox, uprightFormulaLayout } from "./formulaOrientation.js";
import { normalizeExcelCellReferences } from "./excelCellReferences.js";

const cellReference = /\$?[A-Z]{1,3}\$?\d{1,7}\b/u;
const relation = /[=≤≥≠≈<>]/u;
const operation = /[+−–*×·÷/^√∫∑]/u;
const reactionArrow = /[→⇌⇒⇄]|->/u;
const trigFunction = /(?<![\p{L}\d_])(?:arc)?(?:sin|cos|tan|cot|tg|ctg)(?=\s|[(²³⁰-⁹]|(?:\p{L})(?![\p{L}\p{N}_]))/giu;
const printedTrig = /(?:arc)?(?:sin|cos|tan|cot|tg|ctg)\s+\p{L}|[√²³]/iu;
const chemistry = /^(?:\d*\s*)?(?:[A-Z][a-z]?[\d₀-₉]*|[()[\]\d₀-₉])+[²³⁴⁵⁶⁷⁸⁹¹⁰⁺⁻+−-]*$/u;
const chemicalEvidence = /[₀-₉⁺⁻]|[A-Z][a-z]?[\d₀-₉]+(?:[A-Z]|$)|\)[\d₀-₉]|\d[+−-]$|^[A-Z][a-z]?(?:[A-Z][a-z]?){2,}$/u;
const elements = new Set(("H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr "
  + "Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu "
  + "Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og").split(" "));
const mathInstruction = /(?:реш(?:и|ите)\s+уравнение|вычисл(?:и|ите)|найдите\s+значение)/iu;
const exerciseHeading = /^(?:(?:\d{1,3}\s*[.)]|[∞•])\s*)?(?:(?:реш(?:и|ите|ить)\s+(?:примеры|(?:однородн\p{L}+\s+)?уравнени\p{L}*)(?=$|\s|[:,.])|вычисл(?:и|ите|ить)(?=$|\s|[:,.])|най(?:ди|дите|ти)(?=$|\s|[:,.])|(?:упр\.|упражнени\p{L}*|задача)\s*(?:№\s*)?\d)|(?:calculate|evaluate|solve|simplify|find the value)(?=$|\s|[:,.]))/iu;
const referenceHeading = /^(?:(?:\d{1,3}\s*[.)]|[∞•])\s*)?(?:справка|памятка|(?:(?:основные|справочные|тригонометрические|математические)\s+){0,2}(?:формул(?:а|ы)|тождеств(?:о|а))(?:\s+\p{L}+){0,4}|reference|identities|formulas?)\s*(?=$|:)/iu;
const unfinishedArithmetic = /^(?=[^=]*\d)(?=[^=]*[+−–*×·÷/\-])[\d\s.,()+−–*×·÷/\-]+=\s*$/u;

function isSpecies(value) {
  const symbols = value.match(/[A-Z][a-z]?/gu) || [];
  return chemistry.test(value) && symbols.length > 0 && symbols.every(symbol => elements.has(symbol));
}

export function isChemicalReaction(text) {
  const sides = text.trim().replace(/[.;]$/u, "").split(/\s*(?:[→↔⇌⇒⇄=]|->)\s*/u);
  const terms = [];
  const valid = sides.length === 2 && sides.every(side => {
    const species = side.replace(/^>\s*/u, "").split(/\s*\+(?!\s*(?:\+|$))\s*/u);
    return species.length > 0 && species.every(part => {
      const term = latinChemistry(part.replace(/\s/gu, "").replace(/[↑↓]$/u, ""))
        .replace(/^0(?=[₀-₉])/u, "O").replace(/([A-Za-z][₂2])0$/u, "$1O");
      terms.push(term);
      return isSpecies(term);
    });
  });
  return valid && terms.some(term => (term.match(/[A-Z]/gu) || []).length > 1 || /[₀-₉]/u.test(term));
}

const ionLabel = /^(?:катион|анион|радикал|ион)$/iu;
const chemistryLetter = /[ВСНОРКХа]/gu;
const latinChemistry = value => value.replace(chemistryLetter, letter =>
  ({ В: "B", С: "C", Н: "H", О: "O", Р: "P", К: "K", Х: "X", а: "a" })[letter]);
const chemistryContext = /гидроксид|неорганическ|диссоциац|оксидами|гибридизац|сопряжени/iu;

function isNamedIon(value) {
  const plain = latinChemistry(value).replace(/[°•·]$/u, "");
  return !/^[IVXLCDM]+$/u.test(plain) && (plain.match(/[A-Z]/gu) || []).length >= 2 && (isSpecies(plain)
    || /^R(?:[A-Z][a-z]?[\d₀-₉]*){2,}[²³⁴⁵⁶⁷⁸⁹¹⁰⁺⁻+−-]*$/u.test(plain) && isSpecies(plain.slice(1)));
}

function inlineCompounds(words) {
  const found = [];
  for (let start = 0; start < words.length; start++) {
    let best = -1;
    let joined = "";
    for (let end = start; end < Math.min(start + 8, words.length); end++) {
      const word = words[end], previous = words[end - 1];
      if (end > start && word.left - previous.right > Math.min(word.height, previous.height) * 0.18) break;
      joined += word.text;
      const cleaned = latinChemistry(joined);
      const clearSpecies = /[a-z\d₀-₉⁺⁻]|^(?:KOH|NaOH)$/u.test(cleaned)
        && (isNamedIon(cleaned) || /^[A-Z][a-z][\d₀-₉]+$/u.test(cleaned) && isSpecies(cleaned));
      const balanced = (cleaned.match(/\(/gu) || []).length === (cleaned.match(/\)/gu) || []).length;
      if (clearSpecies && balanced) best = end;
    }
    if (best < start) continue;
    found.push(words.slice(start, best + 1));
    start = best;
  }
  return found;
}

export function hasPrintedTrigonometry(text) {
  return relation.test(text) && printedTrig.test(text) && text.replace(trigFunction, "") !== text;
}

function isStrongExcelFormula(text) {
  return /^=\s*[\p{L}_][\p{L}\d_.]*\s*\(/u.test(text)
    || cellReference.test(normalizeExcelCellReferences(text));
}

function excelConditionRows(lines) {
  const starts = lines.flatMap((line, index) => {
    const position = line.words.findIndex((word, offset) => offset > 0 && word.text.startsWith("=")
      && word.left - line.words[offset - 1].right >= line.height);
    if (position < 0) return [];
    const label = line.words.slice(0, position);
    const formula = line.words.slice(position);
    if (label.filter(word => /\p{L}{2,}/u.test(word.text)).length < 2
      || !isStrongExcelFormula(formula.map(word => word.text).join(" "))) return [];
    return [{ index, position, left: formula[0].left, labelLeft: label[0].left, height: line.height }];
  });
  const paired = new Map();
  for (const row of starts) {
    const aligned = starts.filter(other => Math.abs(row.left - other.left) <= row.height
      && Math.abs(row.labelLeft - other.labelLeft) <= row.height);
    if (aligned.length < 2) continue;
    const label = lines[row.index].words.slice(0, row.position);
    const next = aligned.find(other => other.index > row.index);
    for (let index = row.index + 1; index < (next?.index ?? lines.length); index++) {
      const line = lines[index];
      if (line.y - lines[index - 1].y > row.height * 1.8 || line.words.some(word => word.right > row.left - row.height / 2)
        || line.words[0].left < row.labelLeft - row.height || line.words[0].left > row.labelLeft + row.height) break;
      label.push(...line.words);
    }
    const condition = label.map(word => word.text).join(" ").replace(/\s+([,.;:»)])/gu, "$1")
      .replace(/([«(])\s+/gu, "$1");
    paired.set(row.index, { position: row.position, condition });
  }
  return paired;
}

function classify(text, before, nearby) {
  if (/[→↔⇌⇒⇄=]|->/u.test(text) && isChemicalReaction(text)) return { type: "chemistry", confidence: "clear" };
  if (/^=\s*[+−-]?\d+(?:[.,]\d+)?[.;]?$/u.test(text) && hasPrintedTrigonometry(before)) {
    return { type: "math", confidence: "suggested", partial: true, verticalContinuation: true };
  }
  if (/^=\s*(?:=|[+−-]?\d+(?:[.,]\d+)?[.;]?\s*$)/u.test(text)) return null;
  if (/^\s*=\s*\S/u.test(text)) {
    const strong = isStrongExcelFormula(text);
    return { type: "excel", confidence: strong ? "clear" : "suggested" };
  }
  const species = text.split(/\s+\+\s+|\s*(?:→|⇌|⇒|->|⇄)\s*/u).map(part => part.replace(/\s+/gu, ""));
  const knownSpecies = species.every(isSpecies);
  const looksLikeCell = species.length === 1 && /^[A-Z]{1,3}\d+$/u.test(species[0])
    && !/^(?:H2|N2|O2|O3|F2|Cl2|Br2|I2|P4|S8)$/u.test(species[0]);
  if (knownSpecies && !looksLikeCell && species.some(part => chemicalEvidence.test(part))) {
    return { type: "chemistry", confidence: "clear" };
  }
  if (reactionArrow.test(text) && knownSpecies) {
    return { type: "chemistry", confidence: "suggested" };
  }
  const shortTokens = !/\p{L}{4,}/u.test(text.replace(/\b(?:sqrt|frac)\b/gu, "").replace(trigFunction, ""));
  const mathSymbols = /[≤≥≠≈√∫∑^₀-₉⁰-⁹¹²³]/u.test(text);
  if (shortTokens && (mathSymbols || (relation.test(text) && (operation.test(text) || /\p{L}/u.test(text))))) {
    const missingVariable = mathInstruction.test(before) && !/\p{L}/u.test(text) && /уравнение/iu.test(before);
    const partial = /^\s*[≤≥≠≈<>]/u.test(text);
    return { type: "math", confidence: missingVariable || partial ? "suggested" : "clear", partial,
      textOnly: !missingVariable && !nearby && /^[\d\s()+*×·÷−/-]+=\s*$/u.test(text) };
  }
  if (shortTokens && ((/[×·÷√∫∑^]/u.test(text) || /\d\s+[+−-]\s+\d/u.test(text) && !/\p{L}/u.test(text))
    && /\d/u.test(text) || nearby && relation.test(text)
    || mathInstruction.test(before) && /\d.*=/u.test(text))) return { type: "math", confidence: "suggested" };
  return null;
}

export const formulaAnchorKey = value => String(value || "").replace(/\s/gu, "");

function combineMathFragments(candidates) {
  const absorbed = new Set();
  for (const tail of candidates.filter(candidate => candidate.type === "math" && candidate.partial)) {
    const nearby = candidates.filter(other => {
      if (other.type !== "math" || other.partial) return false;
      if (other.exercise !== tail.exercise) return false;
      if (tail.verticalContinuation) return other.lineIndex === tail.lineIndex - 1
        && hasPrintedTrigonometry(other.ocr) && Math.abs(other.left - tail.left) <= tail.height * 2;
      if (relation.test(other.ocr)) return false;
      const gap = tail.left - other.right;
      return other.left < tail.left && gap >= -tail.height && gap <= tail.height * 3
        && Math.abs(other.y - tail.y) <= tail.height * 1.8;
    });
    if (nearby.length !== 1) continue;
    const head = nearby[0];
    head.partial = !tail.verticalContinuation;
    if (tail.verticalContinuation) head.multiline = true;
    head.confidence = "clear";
    head.textOnly = false;
    head.ocr += `\n${tail.ocr}`;
    head.box = { left: Math.min(head.box.left, tail.box.left), top: Math.min(head.box.top, tail.box.top),
      right: Math.max(head.box.right, tail.box.right), bottom: Math.max(head.box.bottom, tail.box.bottom) };
    head.words = [...new Set([...head.words, ...tail.words])].slice(0, 60);
    absorbed.add(tail);
  }
  return candidates.filter(candidate => !absorbed.has(candidate))
    .map(({ left, right, y, height, lineIndex, verticalContinuation, ...candidate }, index) => ({ ...candidate, id: String(index + 1) }));
}

function splitMathLine(words) {
  const chunks = [];
  let start = 0;
  for (let index = 0; index < words.length - 1; index++) {
    const word = words[index].text;
    const commaBetweenAssignments = word === "," && /\d$/u.test(words[index - 1]?.text || "");
    if (!word.endsWith(";") && !commaBetweenAssignments) continue;
    const left = words.slice(start, index + 1);
    const right = words.slice(index + 1);
    const next = right.slice(0, 3).map(word => word.text).join(" ");
    if (!left.some(word => word.text.includes("=")) || !/^(?:\d*\s*)?\p{L}\s*=/u.test(next)) continue;
    const last = left.at(-1);
    if (/^[;,]$/u.test(last.text)) left.pop();
    else left[left.length - 1] = { ...last, text: last.text.slice(0, -1) };
    chunks.push(left);
    start = index + 1;
  }
  chunks.push(words.slice(start));
  return chunks.map(chunk => {
    const first = chunk.findIndex(word => !/^(?:решение:?|имеем|тогда|:)$/iu.test(word.text));
    const start = first > 0 && chunk.slice(first).some(word => word.text.includes("=")) ? first : 0;
    return chunk.slice(start);
  });
}

// Used only with the verified Google artifact. The first annotation is the page text.
export function detectFormulas(source, { includeExercises = false } = {}) {
  if (!source?.width || !source.height || !Array.isArray(source.textAnnotations)
    || source.textAnnotations.length > 5000) return [];
  const { layout, rotation } = uprightFormulaLayout(source);
  const chemicalPage = chemistryContext.test(layout.text || "");
  const words = layoutWords(layout.textAnnotations);
  const lines = linesOf(words);
  const excelRows = excelConditionRows(lines);
  const candidates = [];
  let inExercise = false;
  for (const [index, line] of lines.entries()) {
    const lineText = line.words.map(word => word.text).join(" ");
    if (exerciseHeading.test(lineText)) inExercise = true;
    if (referenceHeading.test(lineText)) inExercise = false;
    const excelRow = excelRows.get(index);
    const chunks = [[]];
    const ordinaryWords = excelRow ? line.words.slice(0, excelRow.position) : line.words;
    for (const word of ordinaryWords) {
      const previous = chunks.at(-1).at(-1);
      if (previous && word.left - previous.right > Math.max(word.height, previous.height) * 2.4) chunks.push([]);
      chunks.at(-1).push(word);
    }
    const excelWords = excelRow && line.words.slice(excelRow.position);
    if (excelWords) chunks.push(excelWords);
    const ionChunks = line.words.flatMap((word, position) => {
      const ion = line.words[position + 1];
      if (!ionLabel.test(word.text) || !ion || !isNamedIon(ion.text)) return [];
      const next = line.words[position + 2];
      return [{ words: next && /^[°•·⁺⁻]$/u.test(next.text) ? [ion, next] : [ion], namedIon: true }];
    });
    const ordinary = chunks.flatMap(words => words[0].text.startsWith("=") ? [words] : splitMathLine(words));
    const inline = chemicalPage ? ordinary.flatMap(group => {
      const text = group.map(word => word.text).join(" ");
      if (isChemicalReaction(text)) return [];
      return inlineCompounds(group).filter(words => !ionChunks.some(ion => words.some(word => ion.words.includes(word))))
        .map(words => ({ words, namedIon: true }));
    }) : [];
    const entries = [...ordinary.map(words => ({ words, namedIon: false })), ...ionChunks, ...inline]
      .sort((a, b) => a.words[0].left - b.words[0].left);
    for (const { words: chunk, namedIon } of entries) {
      if (!namedIon && [...ionChunks, ...inline].some(ion => ion.words.every(word => chunk.includes(word)))) continue;
      const before = lines[index - 1]?.words.map(word => word.text).join(" ") || "";
      let text = chunk.map(word => word.text).join(" ").trim();
      const operandWithFaintOperator = /^\d{1,3}\.\s+\(/u.test(text) && mathInstruction.test(before);
      if (!operandWithFaintOperator) text = text.replace(/^\d{1,3}[.)]\s+/u, "");
      const excelStart = text.match(/^(?:[A-Z]{1,3}\s*\d{1,7}\s+)?(?:ƒ\s*x|fx)\s*(?==)/iu);
      if (excelStart) text = text.slice(excelStart[0].length);
      if (!text || text.length > 450) continue;
      const left = chunk[0].left, right = Math.max(...chunk.map(word => word.right));
      const height = Math.max(...chunk.map(word => word.height));
      const top = Math.min(...chunk.map(word => word.top)), bottom = Math.max(...chunk.map(word => word.bottom));
      const neighbors = words.filter(word => word.right > left - height && word.left < right + height
        && Math.abs(word.y - line.y) <= height * 2.4 && !chunk.includes(word));
      const verticalNeighbors = neighbors.some(word => word.y < top || word.y > bottom);
      let kind = namedIon ? { type: "chemistry", confidence: "clear" } : classify(text, before, verticalNeighbors);
      const colon = text.indexOf(":");
      const condition = kind?.type === "excel" && chunk === excelWords ? excelRow.condition : null;
      if (!kind && colon >= 0 && !text.startsWith("=")) {
        const tail = text.slice(colon + 1).trim().replace(/[.;]$/u, "");
        if (tail !== text) {
          kind = classify(tail, before, verticalNeighbors);
          if (kind) text = tail;
        }
      }
      if (!kind) continue;
      const horizontal = height * (condition ? 0.6 : kind.type === "excel" ? 8 : 1.5);
      const vertical = height * (condition ? 0.45 : kind.type === "excel" ? 4 : 2.5);
      const box = { left: Math.max(0, Math.floor(left - horizontal)), top: Math.max(0, Math.floor(top - vertical)),
        right: Math.min(layout.width, Math.ceil(right + horizontal)), bottom: Math.min(layout.height, Math.ceil(bottom + vertical)) };
      if (box.left >= box.right || box.top >= box.bottom) continue;
      const exercise = kind.type === "math" && (inExercise || unfinishedArithmetic.test(text))
        || inExercise && kind.type === "excel" && kind.confidence === "suggested";
      candidates.push({ ocr: text, ...kind, ...(condition ? { condition } : {}), exercise, box, left, right, y: line.y, height, lineIndex: index,
        words: (condition ? chunk : [...chunk, ...neighbors]).slice(0, 40)
          .map(({ text, left, top, right, bottom }) => ({ text, left, top, right, bottom })) });
    }
  }
  const project = box => rotateFormulaBox(box, layout.width, layout.height, 360 - rotation);
  const grouped = combineMathFragments(candidates).map(candidate => rotation ? { ...candidate, rotation,
    box: project(candidate.box), words: candidate.words.map(project) } : candidate);
  return includeExercises ? grouped : grouped.filter(candidate => !candidate.exercise)
    .map(({ exercise, ...candidate }) => candidate);
}
