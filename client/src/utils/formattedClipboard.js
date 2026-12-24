import { formatFormattedLine, getFormattedList, nestFormattedLists } from "./formattedText.js";
import { getTableHeaderRows } from "./tableHeaders.js";
import { normalizeAnswerBlanks } from "./answerBlanks.js";

const formatClipboardLine = value => normalizeAnswerBlanks(formatFormattedLine(value));

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function htmlWithLineBreaks(value) {
  return escapeHtml(value).replace(/\r\n?|\n/g, "<br>");
}

export function getFormattedText(content) {
  return (content?.blocks || []).map((block) => {
    if (block.type === "table") {
      return (block.headers.length ? [block.headers, ...block.rows] : block.rows)
        .map((row) => row.map(formatClipboardLine).join("\t")).join("\n");
    }
    if (block.type === "list") {
      const list = getFormattedList(block);
      const indent = "  ".repeat(block.level || 0);
      return list.items.map((item, index) => {
        const prefix = list.lettered ? "" : list.ordered ? `${list.start + index}. ` : "- ";
        return indent + prefix + formatClipboardLine(item);
      }).join("\n");
    }
    return formatClipboardLine(block.text);
  }).filter(Boolean).join("\n\n");
}

function listHtml(block) {
  const list = getFormattedList(block);
  if (list.lettered) {
    const paragraphs = list.items.map(item => `<p style="margin:0">${htmlWithLineBreaks(formatClipboardLine(item))}</p>`).join("");
    return `<div>${paragraphs}${(block.nestedLists || []).map(listHtml).join("")}</div>`;
  }
  const tag = list.ordered ? "ol" : "ul";
  const start = list.ordered ? ` start="${list.start}"` : "";
  return `<${tag}${start}>${list.items.map((item, index) => `<li>${htmlWithLineBreaks(formatClipboardLine(item))}${
    index === list.items.length - 1 ? (block.nestedLists || []).map(listHtml).join("") : ""
  }</li>`).join("")}</${tag}>`;
}

export function getFormattedHtml(content) {
  const excelTable = (content?.blocks || []).some(block => block.type === "table" && Number.isInteger(block.excelFormulaColumn));
  const blocks = nestFormattedLists(content?.blocks).map((block) => {
    if (block.type === "table") {
      const compact=block.headers.length>4;
      const excelPair = Number.isInteger(block.excelFormulaColumn);
      const cell = (tag, value, attributes = "", extraStyle = "") => `<${tag}${attributes} style="border:1px solid #777;padding:${compact?'4px 6px':'6px 8px'};text-align:${tag==='th'?'center':'left'};vertical-align:middle;${extraStyle}">${htmlWithLineBreaks(formatClipboardLine(value))}</${tag}>`;
      const headers = getTableHeaderRows(block).map(row=>`<tr>${row.map(header=>cell("th",header.text,
        ` colspan="${header.colSpan}" rowspan="${header.rowSpan}" scope="${header.colSpan>1?'colgroup':'col'}"`)).join("")}</tr>`).join("");
      const rows = block.rows.map(row => `<tr>${row.map((value, column) => {
        if (column === block.excelFormulaColumn) {
          const sheetsText = escapeHtml(JSON.stringify({ 1: 2, 2: formatClipboardLine(value) }));
          return cell("td", value, ` x:str="" data-sheets-value="${sheetsText}"`,
            'white-space:nowrap;mso-number-format:&quot;\\@&quot;;');
        }
        return cell("td", value, "", excelPair ? "white-space:normal;" : "");
      }).join("")}</tr>`).join("");
      const sheetRoot = excelPair ? ' data-sheets-root="1"' : "";
      const table = `<table${sheetRoot} border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;font-size:${compact?'9pt':'10.5pt'};">${headers ? `<thead>${headers}</thead>` : ""}<tbody>${rows}</tbody></table>`;
      return excelPair ? `<google-sheets-html-origin>${table}</google-sheets-html-origin>` : table;
    }
    if (block.type === "list") {
      return listHtml(block);
    }
    const tag = block.type === "heading" ? "h3" : "p";
    const text = htmlWithLineBreaks(formatClipboardLine(block.text));
    return `<${tag}>${text}</${tag}>`;
  }).join("\n");
  const excelNamespace = excelTable ? ' xmlns:x="urn:schemas-microsoft-com:office:excel"' : "";
  return `<!DOCTYPE html><html${excelNamespace}><head><meta charset="utf-8"></head><body>${blocks}</body></html>`;
}

export async function writeClipboardContent(text, { html } = {}, environment = globalThis) {
  const clipboard = environment.navigator?.clipboard;
  if (html) {
    if (!clipboard?.write || !environment.ClipboardItem) {
      throw Object.assign(new Error("Rich clipboard is unavailable"), { code: "RICH_CLIPBOARD_UNAVAILABLE" });
    }
    await clipboard.write([new environment.ClipboardItem({
      "text/plain": new environment.Blob([text], { type: "text/plain" }),
      "text/html": new environment.Blob([html], { type: "text/html" })
    })]);
  } else {
    await clipboard.writeText(text);
  }
}
