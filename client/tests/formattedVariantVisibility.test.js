import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

const paragraph = text => ({ type: "paragraph", text });
const base = { title: "Запись", status: "processed", cleanText: "Первый абзац.\n\nВторой абзац.",
  text: "Первый абзац.\n\nВторой абзац.", formattedContent: { blocks: [paragraph("Первый абзац."), paragraph("Второй абзац.")] } };

test("formatted tab is hidden only for an exact duplicate of plain paragraphs", async t => {
  const vite = await createServer({ root: fileURLToPath(new URL("../", import.meta.url)), configFile: false,
    plugins: [react()], optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false }, appType: "custom" });
  try {
    const { default: DocumentTextVariants } = await vite.ssrLoadModule("/src/components/DocumentTextVariants.jsx");
    const cases = [
      { name: "exact paragraphs hide the duplicate and fall back from an initial formatted tab", visible: false },
      { name: "different paragraph boundaries remain useful", info: { cleanText: "Первый абзац.\nВторой абзац." }, visible: true },
      { name: "different letter case remains visible", info: { cleanText: "первый абзац.\n\nВторой абзац." }, visible: true },
      { name: "spaces inside a line remain significant", info: { cleanText: "Первый  абзац.\n\nВторой абзац." }, visible: true },
      { name: "leading indentation remains significant", info: { cleanText: "  Первый абзац.\n\nВторой абзац." }, visible: true },
      { name: "different literal symbols remain significant", info: { cleanText: "Первый абзац;\n\nВторой абзац." }, visible: true },
      { name: "heading survives even when all text matches", info: { formattedContent: { blocks: [
        { type: "heading", text: "Первый абзац." }, paragraph("Второй абзац.") ] } }, visible: true },
      { name: "title promoted to a heading is preserved", info: { title: "Первый абзац." }, visible: true },
      { name: "list survives matching plain text", info: { cleanText: "- Первый пункт", formattedContent: {
        blocks: [{ type: "list", items: ["Первый пункт"] }] } }, visible: true },
      { name: "table survives matching plain text", info: { cleanText: "A\tB\n1\t2", formattedContent: {
        blocks: [{ type: "table", headers: ["A", "B"], rows: [["1", "2"]] }] } }, visible: true },
      { name: "table source stays visible before restoration", info: { cleanText: "Ячейки", formattedContent: {
        blocks: [{ type: "table_source", tableId: 1, text: "Ячейки" }] } }, visible: true },
      { name: "possible table blocks duplicate hiding", info: { hasTable: true }, visible: true },
      { name: "ready table awaiting download blocks duplicate hiding", info: { tableStatus: "ready" }, visible: true },
      { name: "table retry or error blocks duplicate hiding", info: { tableStatus: "error" }, visible: true },
      { name: "guest lock remains unchanged", authenticated: false, visible: true },
      { name: "recognized document keeps its existing state", info: { status: "recognized" }, pending: true, visible: true },
      { name: "unknown processing state is kept", info: { status: "loading" }, visible: true },
      { name: "unknown block type is not treated as a plain paragraph", info: { formattedContent: {
        blocks: [{ type: "formula", text: "Первый абзац." }, paragraph("Второй абзац.")] } }, visible: true },
      { name: "paragraph with unknown formatting metadata is kept", info: { formattedContent: {
        blocks: [{ ...paragraph("Первый абзац."), indent: 1 }, paragraph("Второй абзац.")] } }, visible: true },
      { name: "single block with internal blank lines is kept conservatively", info: { formattedContent: {
        blocks: [paragraph(base.cleanText)] } }, visible: true },
      { name: "plain fallback generated from the same text adds no structure", info: { formattedContent: null }, visible: false },
      { name: "short numeric result keeps the Text tab for a guest", authenticated: false, visible: false,
        info: { cleanText: "548997564", text: "548997564", formattedIsRedundant: true } },
      { name: "empty result is not called a duplicate", info: { cleanText: "", text: "", formattedContent: null }, visible: true },
      { name: "original OCR tab is preserved when formatted duplicate disappears", info: { text: "Другой исходный OCR" }, visible: false, source: true },
      { name: "guests and signed-in users share the same order with different default tabs",
        info: { hasTable: true, text: "Другой исходный OCR" }, visible: true, defaultTabs: true },
      { name: "manual improved text different from Text is preserved", improvementRequest: {
        status: "improved", originalCleanText: base.cleanText, improvedText: "другое улучшенное содержимое" }, visible: true }
    ];
    for (const scenario of cases) await t.test(scenario.name, () => {
      const info = { ...base, ...scenario.info };
      const before = JSON.stringify(info);
      const render = (isAuthenticated, initialTab) => renderToStaticMarkup(createElement(DocumentTextVariants, {
        documentId: "synthetic-visibility", info, isAuthenticated,
        initialTab, authProviders: [], enrichmentPending: scenario.pending,
        improvementRequest: scenario.improvementRequest, onCopy: () => true
      }));
      const readTabs = markup => Array.from(markup.matchAll(/<button\b[^>]*role="tab"[^>]*>([\s\S]*?)<\/button>/gu), match => ({
        label: match[1].replace(/<[^>]*>/gu, "").replace(/[?!]$/u, ""), selected: match[0].includes('aria-selected="true"')
      }));
      const html = render(scenario.authenticated !== false, scenario.defaultTabs ? undefined : "formatted");
      const tabs = readTabs(html);
      assert.equal(tabs.some(tab => tab.label === "Оформленный"), scenario.visible);
      if (info.hasTable) {
        assert.deepEqual(tabs[0], { label: "Оформленный", selected: true });
        assert.equal(tabs[1].label, "Таблицы");
      }
      if (scenario.defaultTabs) {
        const order = ["Оформленный", "Таблицы", "Текст", "Исходный (без замен)"];
        assert.deepEqual(tabs.map(tab => tab.label), order);
        const guestTabs = readTabs(render(false));
        assert.deepEqual(guestTabs.map(tab => tab.label), order);
        assert.deepEqual(guestTabs.filter(tab => tab.selected), [{ label: "Текст", selected: true }]);
      }
      if (!scenario.visible) {
        assert.doesNotMatch(html, /class="document-page__formatted"/u);
        assert.ok(html.includes(info.cleanText.split("\n")[0]));
        assert.deepEqual(tabs.filter(tab => tab.selected), [{ label: "Текст", selected: true }]);
        if (!scenario.source) assert.equal(tabs.length, 1);
      }
      if (scenario.source) assert.ok(tabs.some(tab => tab.label === "Исходный (без замен)"));
      assert.equal(JSON.stringify(info), before, "display must not modify the saved result");
    });
    await t.test("formula review notes sit below the formula list and review action", () => {
      const html = renderToStaticMarkup(createElement(DocumentTextVariants, {
        documentId: "formula-notes", isAuthenticated: true, initialTab: "formulas", onCopy: () => true,
        info: { ...base, formulas: { status: "ready", hasSuggested: true, canRetry: true,
          items: [{ id: "1", type: "excel", text: "=A1+1", uncertain: true }] } }
      }));
      assert.match(html, /<code>=A1\+1<\/code>[\s\S]*Проверить по фото[\s\S]*class="document-page__result-notes"[\s\S]*Сверьте символы с фото/u);
      assert.match(html, /class="document-page__formula-card"[\s\S]*>1\.<\/span>[\s\S]*<code>=A1\+1<\/code>[\s\S]*title="Скопировать формулу"[\s\S]*class="document-page__formula-type">Excel/u);
    });
    await t.test("a guest sees the Excel table lock while only the coordinates are available", () => {
      const render = formulas => renderToStaticMarkup(createElement(DocumentTextVariants, {
        documentId: "guest-excel", isAuthenticated: false, initialTab: "tables", authProviders: [], onCopy: () => true,
        info: { ...base, hasTable: false, formattedContent: null, formulas }
      }));
      const pending = { status: "processing", items: [] };
      assert.doesNotMatch(render(pending), /Таблицы — восстановить после входа/u);
      const html = render({ ...pending, hasExcelTable: true });
      assert.match(html, /aria-label="Таблицы — восстановить после входа"[^>]*>Таблицы<svg/u);
      assert.doesNotMatch(html, /Скопировать таблицы в Word или Excel/u);
    });
    await t.test("Excel pairs returned as two lists become a ready table in both tabs", () => {
      const conditions = ["Дата раньше сегодняшней", "Выделить каждую вторую строку"];
      const items = [
        { id: "1", type: "excel", condition: conditions[0], text: "=$C2<СЕГОДНЯ()", anchor: "=$С2<СЕГОДНЯ ()" },
        { id: "2", type: "excel", condition: conditions[1], text: "=ОСТАТ(СТРОКА();2)=0", anchor: "=OCTAT(CTPOKA();2)=0" }
      ];
      const info = { ...base, hasTable: false, tableStatus: "not_started",
        formattedContent: { blocks: [
          { type: "list", items: conditions },
          { type: "list", items: ["=$C2<СЕГОДНЯ()", "=ОСТАТ(СТРОКА(); 2)=0"] }
        ] },
        formulas: { status: "ready", items }
      };
      for (const initialTab of ["formatted", "tables"]) {
        const html = renderToStaticMarkup(createElement(DocumentTextVariants, {
          documentId: "excel-conditions", isAuthenticated: true, initialTab, onCopy: () => true, info
        }));
        const table = html.match(/<table[\s\S]*?<\/table>/u)?.[0] || "";
        assert.match(table, /Дата раньше сегодняшней[\s\S]*=\$C2&lt;СЕГОДНЯ\(\)[\s\S]*Выделить каждую вторую строку[\s\S]*=ОСТАТ\(СТРОКА\(\);2\)=0/u,
          `${initialTab}: ${table || html.replace(/<style[\s\S]*?<\/style>/gu, "").slice(0, 2500)}`);
        assert.match(html, /role="tab"[^>]*>Таблицы<\/button>/u);
        assert.equal((table.match(/class="document-page__excel-formula-cell"/gu) || []).length, 2);
        assert.doesNotMatch(html, /Восстановить таблицы|Пополнить пакет|Таблицы — нужен пакет/u);
      }
    });
    await t.test("a whole program uses only the document copy control even when OCR divides it", () => {
      const first = { kind: "program", lines: [{ text: "def show(value):" }, { text: "\tprint(value)" }] };
      for (const codeReview of [{ codeOnly: true, blocks: [first] }, {
        codeOnly: false, blocks: [first, { kind: "text", text: "line" },
          { kind: "program", lines: [{ text: "\treturn value" }] }]
      }]) {
        const html = renderToStaticMarkup(createElement(DocumentTextVariants, {
          documentId: "program-copy", isAuthenticated: true, initialTab: "text", onCopy: () => true,
          info: { ...base, codeReview }
        }));
        assert.equal([...html.matchAll(/title="Скопировать (?:программный код|текст)"/gu)].length, 1);
        assert.match(html, /<\/pre>[\s\S]*class="document-page__copy-wrap"/u);
      }
    });
  } finally { await vite.close(); }
});
