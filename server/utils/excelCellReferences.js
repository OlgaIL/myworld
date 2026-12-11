const cyrillic = "АВЕКМНОРСТУХавекмнорстух";
const latin = "ABEKMHOPCTYXabekmhopctyx";
const lookalikes = new RegExp(`[${cyrillic}]`, "gu");
const cellAddress = String.raw`(?<![\p{L}\p{N}_.\\$])(\$?)([A-Za-z${cyrillic}]{1,3})(\$?)([1-9]\d{0,6})(?![\p{L}\p{N}_.\\$\[]|\s*\()`;
const formulaTokens = new RegExp([
  String.raw`"(?:[^"]|"")*"|'(?:[^']|'')*'`,
  String.raw`\[[^\]]*\]`,
  String.raw`[\p{L}\p{N}_.\\]+(?::[\p{L}\p{N}_.\\]+)?!`,
  cellAddress
].join("|"), "gu");

export function normalizeExcelCellReferences(formula) {
  if (typeof formula !== "string" || !formula.startsWith("=")) return formula;
  // Skip quoted text, sheet names and structured references before matching A1 addresses.
  return formula.replace(formulaTokens, (token, columnLock, column, rowLock, row) => {
    if (!column || Number(row) > 1048576) return token;
    const mapped = column.replace(lookalikes, char => latin[cyrillic.indexOf(char)]);
    if (mapped.length === 3 && mapped.toUpperCase() > "XFD") return token;
    return `${columnLock}${mapped}${rowLock}${row}`;
  });
}
