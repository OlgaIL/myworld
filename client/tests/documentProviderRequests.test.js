import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

test("the private provider counts appear directly under both document layouts", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../", import.meta.url)), configFile: false, plugins: [react()],
    optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false }, appType: "custom"
  });
  try {
    const { default: MultipageDocument } = await vite.ssrLoadModule("/src/components/MultipageDocument.jsx");
    const document = { id: "doc", activity: {}, title: "Готовая запись", archiveAt: "2026-12-14T10:00:00Z",
      availableActions: { delete: true, append: true } };
    const page = { pageId: "1", status: "processed", filename: "1.jpg", displayTitle: document.title, cleanText: "Готовый текст" };
    const providerRequests = { googleOcr: 1, timewebFormatting: 1, timewebFollowup: 3, partial: false };

    function render(pages, requests) {
      return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(MultipageDocument, {
        name: "d-doc", user: { totalRemaining: 3 },
        documentReader: { previous: () => ({ document, pages, providerRequests: requests }) },
        upload: {}
      })));
    }

    for (const pages of [[page], [page, { ...page, pageId: "2", filename: "2.jpg" }]]) {
      assert.doesNotMatch(render(pages), /Google OCR/);
      assert.match(render(pages, null), /Запросы к провайдерам · нет данных/);
      const withCounts = render(pages, providerRequests);
      assert.match(withCounts, /<h2>Готовая запись<\/h2>.*Google OCR — <strong>1<\/strong>/s);
      assert.match(withCounts, /Timeweb — <strong>4<\/strong> \(оформление 1, уточнения 3\)/);
      assert.match(withCounts, /Всего — <strong>5<\/strong>/);
      assert.equal(withCounts.match(/Google OCR/g).length, 1);
    }
  } finally {
    await vite.close();
  }
});
