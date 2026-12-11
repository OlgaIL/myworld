import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { mapGuestDocumentInfo } from "../../server/utils/guest.js";
import { mapPhotoInfo } from "../../server/utils/photos.js";
import { writeClipboardContent } from "../src/utils/formattedClipboard.js";

const address = "https://example.com/Ab_(X)?q=A%2Fb&x=1+2#Part_2";
const secondAddress = "https://пример.рф/Ёж?a=O0Il1#Раздел";
const text = "Обычный абзац.";
const row = { id: 1, filename: "example.jpg", status: "processed", ocr_text: text, clean_text: text,
  formatted_content: { blocks: [{ type: "paragraph", text }] },
  document_links: { items: [
    { text: address, status: "ready", marks: [] },
    { text: secondAddress, status: "review", marks: [secondAddress.indexOf("O0")] }
  ] } };

test("the actual Formatted panel exposes per-link copy to guests and when text is a duplicate", async () => {
  const vite = await createServer({ root: fileURLToPath(new URL("../", import.meta.url)), configFile: false,
    plugins: [react()], optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false }, appType: "custom" });
  try {
    const { default: Variants } = await vite.ssrLoadModule("/src/components/DocumentTextVariants.jsx");
    const { getGuestDocumentResult } = await vite.ssrLoadModule("/src/hooks/useGuestDocumentPageData.js");
    const render = (info, isAuthenticated, initialTab = "formatted") => renderToStaticMarkup(createElement(Variants, {
      documentId: "example.jpg", info, isAuthenticated,
      initialTab, authProviders: [], onCopy: () => true
    }));
    const guest = mapGuestDocumentInfo({ ...row, formatted_content: {
      blocks: [{ type: "heading", text: "Закрытый заголовок" }, { type: "paragraph", text }]
    } });
    const locked = render(getGuestDocumentResult(guest), false);
    assert.match(locked, /Оформленный вариант доступен после входа/u);
    assert.doesNotMatch(locked, /Закрытый заголовок|Скопировать оформленный текст/u);
    const auth = render(mapPhotoInfo(row), true);
    const guestDuplicate = render(getGuestDocumentResult(mapGuestDocumentInfo(row)), false);
    for (const html of [locked, auth, guestDuplicate]) {
      assert.match(html, /aria-selected="true"[^>]*>Оформленный/u);
      assert.equal([...html.matchAll(/title="Скопировать ссылку"/gu)].length, 2);
      assert.ok(html.includes(address.replace("&", "&amp;")));
      assert.match(html, /<mark>O<\/mark>0Il1/u);
      assert.doesNotMatch(html, /<details|<input|Исправить ссылку|Сверить ссылку/u);
      assert.match(html, /class="document-links"[\s\S]*class="document-page__result-notes"[^>]*><p>Сверьте отмеченные ссылки с фото/u);
    }
    for (const html of [auth, guestDuplicate]) {
      assert.doesNotMatch(html, /Обычный абзац|Оформленный вариант доступен после входа/u);
    }
    const formattedWithOriginalLinks = render(mapPhotoInfo({ ...row, formatted_content: { blocks: [
      { type: "heading", text: "Ссылки из инструкции" },
      { type: "list", items: [address, secondAddress, "Важное примечание из документа"] }
    ] } }), true);
    const [mainText, footer] = formattedWithOriginalLinks.split('<section class="document-links"');
    assert.match(mainText, /Важное примечание из документа/u);
    assert.ok(mainText.includes(`<li>${address.replace("&", "&amp;")}</li>`));
    assert.ok(mainText.includes(`<li>${secondAddress}</li>`));
    assert.match(footer, /<h3[^>]*>Ссылки:<\/h3>/u);
    assert.equal([...footer.matchAll(/title="Скопировать ссылку"/gu)].length, 2);

    const title = "Ссылки из инструкции";
    const trailingText = "Дальше обычный текст.";
    const literalText = [title, address, secondAddress, trailingText].join("\n");
    const codeReview = { codeOnly: false, blocks: [
      { kind: "text", text: title },
      { kind: "program", lines: [
        { text: `  ${address}`, marks: [2 + address.indexOf("Ab")] },
        { text: secondAddress, uncertain: true }
      ] },
      { kind: "text", text: trailingText }
    ] };
    for (const info of [{}, { codeReview }]) {
      const source = info.codeReview ? { ...row, document_links: { items: row.document_links.items.map(item => ({
        ...item, status: "ready", marks: []
      })) } } : row;
      const html = render({ ...mapPhotoInfo(source), ...info, title, cleanText: literalText, text: literalText }, true, "text");
      assert.match(html, /<h3>Ссылки из инструкции<\/h3><ul[\s\S]*<\/ul>[\s\S]*Дальше обычный текст\.[\s\S]*Сверьте отмеченные ссылки/u);
      assert.equal([...html.matchAll(/title="Скопировать ссылку"/gu)].length, 2);
      assert.ok(!html.includes("Скопировать код"));
      assert.doesNotMatch(html, /document-code__program/u);
      if (info.codeReview) assert.match(html, /<mark>A<\/mark>b_/u);
      else assert.equal(html.split(address.replace("&", "&amp;")).length - 1, 1);
    }
  } finally { await vite.close(); }
});

test("plain clipboard writes each literal URL and sends no rich content", async () => {
  const written = [];
  const clipboard = { writeText: async value => written.push(value), write: () => assert.fail("rich clipboard") };
  for (const item of row.document_links.items) {
    await writeClipboardContent(item.text, undefined, { navigator: { clipboard } });
  }
  assert.deepEqual(written, [address, secondAddress]);
});
