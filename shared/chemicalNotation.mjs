const subscripts = "₀₁₂₃₄₅₆₇₈₉";
const superscripts = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const equivalentCharacters = [
  "AА", "BВ", "CС", "EЕ", "HН", "KК", "MМ", "OО0₀⁰", "PР", "TТ", "XХ",
  "aа", "cс", "eе", "oо", "pр", "xх", "−-⁻", "+⁺", "•·°",
  ...Array.from({ length: 9 }, (_, i) => `${i + 1}${subscripts[i + 1]}${superscripts[i + 1]}`)
];
const spellings = new Map(equivalentCharacters.flatMap(group => [...group].map(char => [char, group])));

export function chemicalCharacterSpellings(character) {
  return spellings.get(character);
}

// For comparing OCR with verified notation. Never use as display text.
export function chemicalTextKey(value) {
  return [...value.normalize("NFKC").replace(/\s/gu, "")]
    .map(character => chemicalCharacterSpellings(character)?.[0] ?? character).join("");
}
