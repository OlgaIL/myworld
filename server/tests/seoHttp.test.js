import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { PUBLIC_PAGE_PATHS } from "../seo.js";

let baseUrl;
let fixtureDir;
let server;
const builtClientDir = fileURLToPath(new URL("../../client/dist/", import.meta.url));

before(async () => {
  // Keep `npm run test:seo` self-contained while checking real build output.
  const originalNodeEnv = process.env.NODE_ENV;
  try {
    await import("../../client/scripts/build.mjs");
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
  // Load server env only after the client build, so dotenv cannot override
  // the client's VITE_* build configuration in this shared test process.
  const { createApp } = await import("../app.js");
  fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), "word2you-seo-"));
  // Test actual output, not a hand-written substitute.
  fs.copyFileSync(path.join(builtClientDir, "index.html"), path.join(fixtureDir, "index.html"));
  fs.cpSync(path.join(builtClientDir, ".prerender"), path.join(fixtureDir, ".prerender"), { recursive: true });

  server = http.createServer(createApp({ clientDistDirectory: fixtureDir }));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  if (fixtureDir) fs.rmSync(fixtureDir, { recursive: true, force: true });
});

test("serves a real robots.txt with private routes and sitemap", async () => {
  const response = await fetch(`${baseUrl}/robots.txt`);
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/plain\b/);
  assert.match(body, /^User-agent: \*/m);
  assert.match(body, /^Disallow: \/account$/m);
  assert.match(body, /^Disallow: \/documents\/$/m);
  assert.match(body, /^Disallow: \/logout$/m);
  assert.match(body, /^Sitemap: https:\/\/word2you\.ru\/sitemap\.xml$/m);
  assert.doesNotMatch(body, /Disallow: \/photo-to-text/);
});

test("serves an XML sitemap with only canonical public URLs", async () => {
  const response = await fetch(`${baseUrl}/sitemap.xml`);
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^application\/xml\b/);
  assert.match(body, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  for (const pathname of PUBLIC_PAGE_PATHS) {
    const url = `https://word2you.ru${pathname}`;
    assert.match(body, new RegExp(`<loc>${url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</loc>`));
  }
  assert.doesNotMatch(body, /admin-control|\/account|\/documents\/|\/api\/|\/auth\/|<loc>[^<]*\?/);
  assert.ok(body.includes("<loc>https://word2you.ru/packages</loc><lastmod>2026-12-08</lastmod>"));
  assert.ok(body.includes("<loc>https://word2you.ru/terms</loc></url>"));
});

test("adds a self-canonical to every public page source", async () => {
  for (const pathname of PUBLIC_PAGE_PATHS) {
    const response = await fetch(`${baseUrl}${pathname}`);
    const body = await response.text();
    const canonical = `https://word2you.ru${pathname}`;

    assert.equal(response.status, 200, pathname);
    assert.match(response.headers.get("content-type"), /^text\/html\b/, pathname);
    assert.match(body, new RegExp(`<link rel="canonical" href="${canonical}" \\/>`), pathname);
    assert.equal((body.match(/rel="canonical"/g) || []).length, 1, pathname);
    assert.equal((body.match(/property="og:image"/g) || []).length, 1, pathname);
    assert.ok(body.includes('content="https://word2you.ru/word2you-preview.png"'), pathname);
  }
});

test("serves unique meaningful React prerenders without JavaScript or bot-specific content", async () => {
  const pages = [
    { path: "/articles", title: "Инструкции по распознаванию текста — Word2you", h1: "Инструкции по распознаванию текста", text: "Практические советы по работе" },
    { path: "/articles/copy-text-from-photo-phone", title: "Как скопировать текст с фото на iPhone и Android", h1: "Как скопировать текст с фото на iPhone и Android", text: "Google Фото и Google Lens" },
    { path: "/articles/handwriting-to-typed-text", title: "Как перевести рукописный текст в печатный — Word2you", h1: "Как перевести рукописный текст в печатный", text: "Сверьте с оригиналом" },
    { path: "/articles/scan-to-word", title: "Как перенести текст скана в Word — Word2you", h1: "Как перенести текст скана в Word", text: "не выгрузка файла .docx" },
    { path: "/articles/photograph-document", title: "Как сфотографировать документ для распознавания текста", h1: "Как сфотографировать тетрадь или документ для распознавания", text: "Найдите ровный свет" },
    { path: "/packages", title: "Цены и пакеты обработок — Word2you", h1: "Цены и пакеты обработок", text: "Что считается обработкой?" },
    { path: "/", title: "Фото записи в текст и личный архив — Word2you", h1: "Фото записи — в текст и личный архив", text: "Загрузите фото с телефона" },
    { path: "/photo-to-text", title: "Скопировать текст с фото онлайн — Word2you", h1: "Распознайте текст с фото и скопируйте результат", text: "Конспекты и заметки" },
    { path: "/handwriting-to-text", title: "Распознать рукописный текст с фото онлайн — Word2you", h1: "Переведите рукописный текст с фото в печатный", text: "Качество результата зависит от фотографии и разборчивости почерка" },
    { path: "/about", title: "О Word2you — текст с фото и личный архив записей", h1: "Текст с фото и личный архив записей", text: "Выберите свою задачу" },
    { path: "/batch-photo-to-text", title: "Распознать текст с нескольких фото в один документ | Word2you", h1: "Соберите текст с нескольких фото в один документ", text: "Второй вариант означает отправку заказов со своего склада." },
    { path: "/photo-to-word", title: "Текст с фото в Word — распознать и скопировать | Word2you", h1: "Перенесите текст с фотографии в Word", text: "Решение текстовых задач" },
    { path: "/screenshot-to-text", title: "Скопировать текст со скриншота онлайн | Word2you", h1: "Скопируйте текст со скриншота", text: "Три шага от скриншота до текста" },
    { path: "/table-from-photo", title: "Распознать таблицу с фото и скопировать в Word — Word2you", h1: "Распознать таблицу по фото и перенести в Word", text: "Реальный пример: таблица оценок" }
  ];
  const descriptions = new Set();
  for (const page of pages) {
    const response = await fetch(`${baseUrl}${page.path}?utm_source=test&yclid=123`);
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-robots-tag"), null);
    assert.ok(body.includes(`<title>${page.title}</title>`), page.path);
    assert.match(body, /data-prerendered="true"/);
    const h1s = [...body.matchAll(/<h1\b[^>]*>(.*?)<\/h1>/gs)];
    assert.equal(h1s.length, 1, page.path);
    assert.equal(h1s[0][1], page.h1);
    assert.ok(body.includes(page.text), page.path);
    if (page.path === "/packages") {
      for (const price of ["99 ₽", "290 ₽", "590 ₽", "1 490 ₽"]) {
        assert.ok(body.includes(price), price);
      }
    }
    if (page.path === "/photo-to-text") {
      assert.match(body, /<img\b[^>]*src="\/photo-text-examples\/textbook-source\.png"/);
      assert.match(body, /<p>- 1\. В магазин привезли 3 т 250 кг картофеля,/);
      assert.match(body, /<p>- 2\. В саду было 28 рядов фруктовых деревьев\./);
      assert.match(body, /href="\/photo-to-word"/);
      assert.match(body, /href="\/screenshot-to-text"/);
    }
    if (page.path === "/batch-photo-to-text") {
      assert.match(body, /<img\b[^>]*src="\/handwriting-examples\/logistics-photo\.png"/);
      assert.match(body, /<img\b[^>]*src="\/handwriting-examples\/promotion-photo\.png"/);
      assert.match(body, /Проблемы: Пополнение склада/);
      assert.match(body, /href="\/\?intent=batch&amp;placement=batch_hero"/);
      assert.match(body, /href="\/\?intent=batch-trial"/);
    }
    if (page.path === "/photo-to-word" || page.path === "/screenshot-to-text") {
      const uploadLabel = page.path === "/photo-to-word" ? "Загрузить фото документа" : "Загрузить скриншот";
      assert.match(body, new RegExp(`<a\\b[^>]*href="/"[^>]*><svg\\b[^>]*>[\\s\\S]*?</svg>${uploadLabel}</a>`));
    }
    if (page.path === "/photo-to-word") {
      assert.match(body, /href="https:\/\/docs\.google\.com\/document\/d\/[^/]+\/view">Посмотреть текст в Google Документах<\/a>/);
    }
    assert.match(body, /<a\b[^>]*href="\/about"/);
    assert.match(body, /<a\b[^>]*href="\/privacy"/);
    for (const pattern of [/<title\b/g, /name="description"/g, /property="og:title"/g, /property="og:description"/g, /property="og:url"/g, /rel="canonical"/g]) {
      assert.equal([...body.matchAll(pattern)].length, 1, `${page.path}: ${pattern}`);
    }
    const description = body.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(description.length > 80);
    descriptions.add(description);
    assert.ok(body.includes(`property="og:url" content="https://word2you.ru${page.path}"`));
    const botBody = await (await fetch(`${baseUrl}${page.path}?utm_source=test&yclid=123`, { headers: { "User-Agent": "YandexBot" } })).text();
    assert.equal(botBody, body);
    const head = await fetch(`${baseUrl}${page.path}`, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
  }
  assert.equal(descriptions.size, pages.length);
});

test("keeps build prerender files private", async () => {
  const response = await fetch(`${baseUrl}/.prerender/home.html`);
  assert.equal(response.status, 404);
});

test("removes only etext and preserves analytics parameters", async () => {
  const response = await fetch(
    `${baseUrl}/handwriting-to-text?utm_source=yandex&etext=external-token&yclid=123`,
    { redirect: "manual" }
  );

  assert.equal(response.status, 301);
  assert.equal(response.headers.get("location"), "/handwriting-to-text?utm_source=yandex&yclid=123");

  const analyticsResponse = await fetch(
    `${baseUrl}/handwriting-to-text?utm_source=yandex&yclid=123`,
    { redirect: "manual" }
  );
  assert.equal(analyticsResponse.status, 200);
  assert.match(
    await analyticsResponse.text(),
    /<link rel="canonical" href="https:\/\/word2you\.ru\/handwriting-to-text" \/>/
  );
});

test("redirects a known trailing slash and keeps the query", async () => {
  const response = await fetch(`${baseUrl}/photo-to-text/?utm_source=test`, { redirect: "manual" });

  assert.equal(response.status, 301);
  assert.equal(response.headers.get("location"), "/photo-to-text?utm_source=test");
});

test("marks private frontend routes noindex and excludes them from canonical output", async () => {
  for (const pathname of ["/account", "/admin-control", "/documents/example", "/guest-documents/example"]) {
    const response = await fetch(`${baseUrl}${pathname}`);
    const body = await response.text();

    assert.equal(response.status, 200, pathname);
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow", pathname);
    assert.match(body, /<meta name="robots" content="noindex, nofollow" \/>/, pathname);
    assert.doesNotMatch(body, /rel="canonical"/, pathname);
  }
});

test("returns real HTML and JSON 404 responses", async () => {
  const pageResponse = await fetch(`${baseUrl}/seo-audit-missing-test`);
  const pageBody = await pageResponse.text();
  assert.equal(pageResponse.status, 404);
  assert.match(pageResponse.headers.get("content-type"), /^text\/html\b/);
  assert.match(pageBody, /<h1>Страница не найдена<\/h1>/);
  assert.match(pageBody, /<meta name="robots" content="noindex, nofollow" \/>/);

  const apiResponse = await fetch(`${baseUrl}/api/seo-audit-missing-test`);
  assert.equal(apiResponse.status, 404);
  assert.equal(apiResponse.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.match(apiResponse.headers.get("content-type"), /^application\/json\b/);
  assert.deepEqual(await apiResponse.json(), { error: "NOT_FOUND" });
});

test("revalidates cached HTML and serves the new build on the same document URL", async () => {
  const documentUrl = `${baseUrl}/documents/example`;
  const first = await fetch(documentUrl);
  const etag = first.headers.get("etag");
  const original = await first.text();
  assert.ok(etag);
  assert.equal(first.headers.get("cache-control"), "private, no-cache");
  for (const pathname of ["/", "/index.html"]) {
    const response = await fetch(`${baseUrl}${pathname}`, { method: "HEAD" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-cache");
  }

  const revalidate = () => new Promise((resolve, reject) => {
    http.get(documentUrl, { headers: { "If-None-Match": etag } }, response => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", chunk => { body += chunk; });
      response.once("error", reject);
      response.once("end", () => resolve({ status: response.statusCode, body, etag: response.headers.etag }));
    }).once("error", reject);
  });
  assert.equal((await revalidate()).status, 304);

  const indexPath = path.join(fixtureDir, "index.html");
  const previous = fs.readFileSync(indexPath, "utf8");
  const oldEntry = original.match(/<script[^>]+src="([^"]+)"/u)?.[1];
  const newEntry = "/assets/index-release-b.js";
  assert.ok(oldEntry);
  try {
    fs.writeFileSync(indexPath, previous.replace(oldEntry, newEntry));
    const updated = await revalidate();
    assert.equal(updated.status, 200);
    assert.notEqual(updated.etag, etag);
    assert.ok(updated.body.includes(`src="${newEntry}"`));
  } finally {
    fs.writeFileSync(indexPath, previous);
  }
});
