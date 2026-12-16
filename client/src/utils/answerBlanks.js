// Three dots can be ordinary punctuation. Keep underscores inside identifiers intact.
const answerBlank = /(?<![\p{L}\p{N}_])_{3,}(?![\p{L}\p{N}_])|\.{4,}/gu;

export function splitAnswerBlanks(text) {
  const parts = [];
  let end = 0;
  for (const match of text.matchAll(answerBlank)) {
    parts.push(text.slice(end, match.index), "_".repeat(match[0].length));
    end = match.index + match[0].length;
  }
  parts.push(text.slice(end));
  return parts;
}

export function normalizeAnswerBlanks(text) {
  return splitAnswerBlanks(text).join("");
}
