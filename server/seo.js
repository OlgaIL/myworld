import { PUBLIC_PAGE_SEO, SITE_ORIGIN } from "../client/src/publicPageSeo.js";

export function prerenderFileFor(pathname) {
  return PUBLIC_PAGE_SEO[pathname]?.file || null;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

export const PUBLIC_PAGE_PATHS = Object.freeze([
  "/",
  "/articles",
  "/articles/copy-text-from-photo-phone",
  "/articles/handwriting-to-typed-text",
  "/articles/scan-to-word",
  "/articles/photograph-document",
  "/photo-to-text",
  "/photo-to-word",
  "/screenshot-to-text",
  "/handwriting-to-text",
  "/batch-photo-to-text",
  "/table-from-photo",
  "/about",
  "/packages",
  "/terms",
  "/privacy",
  "/consent",
  "/requisites"
]);

const publicPagePaths = new Set(PUBLIC_PAGE_PATHS);
const privatePagePaths = new Set(["/account", "/admin-control", "/admin-control/ocr-check"]);

export function isPublicPagePath(pathname) {
  return publicPagePaths.has(pathname);
}

export function isPrivatePagePath(pathname) {
  return privatePagePaths.has(pathname)
    || /^\/documents\/[^/]+$/.test(pathname)
    || /^\/guest-documents\/[^/]+$/.test(pathname);
}

export function isFrontendPagePath(pathname) {
  return isPublicPagePath(pathname) || isPrivatePagePath(pathname);
}

export function isServicePath(pathname) {
  return pathname === "/api"
    || pathname.startsWith("/api/")
    || pathname === "/admin-api"
    || pathname.startsWith("/admin-api/")
    || pathname === "/auth"
    || pathname.startsWith("/auth/")
    || pathname === "/logout";
}

export function canonicalUrlFor(pathname) {
  return isPublicPagePath(pathname) ? `${SITE_ORIGIN}${pathname}` : null;
}

export function buildRobotsTxt() {
  return [
    "User-agent: *",
    "Disallow: /account",
    "Disallow: /admin-control",
    "Disallow: /documents/",
    "Disallow: /guest-documents/",
    "Disallow: /api/",
    "Disallow: /admin-api/",
    "Disallow: /auth/",
    "Disallow: /logout",
    "Sitemap: https://word2you.ru/sitemap.xml",
    ""
  ].join("\n");
}

export function buildSitemapXml() {
  const urls = PUBLIC_PAGE_PATHS
    .map((pathname) => {
      const date = PUBLIC_PAGE_SEO[pathname]?.lastModified;
      const lastmod = date ? `<lastmod>${date}</lastmod>` : "";
      return `  <url><loc>${canonicalUrlFor(pathname)}</loc>${lastmod}</url>`;
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    "</urlset>",
    ""
  ].join("\n");
}

export function injectSeoHead(html, pathname) {
  const seo = PUBLIC_PAGE_SEO[pathname];
  // Replace managed tags, including existing defaults, rather than appending duplicates.
  html = html.replace(/<link\b[^>]*\brel=["']canonical["'][^>]*>/gi, "")
    .replace(/<meta\b[^>]*\bname=["']robots["'][^>]*>/gi, "")
    .replace(/<meta\b[^>]*\bproperty=["']og:image(?::alt)?["'][^>]*>/gi, "");
  if (seo) {
    html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "")
      .replace(/<meta\b[^>]*\b(?:name=["']description["']|property=["']og:(?:title|description|url)["'])[^>]*>/gi, "");
    const title = escapeHtml(seo.title);
    const description = escapeHtml(seo.description);
    html = html.replace("</head>", `<title>${title}</title>\n<meta name="description" content="${description}" />\n<meta property="og:title" content="${title}" />\n<meta property="og:description" content="${description}" />\n<meta property="og:url" content="${canonicalUrlFor(pathname)}" />\n</head>`);
  }
  const canonicalUrl = canonicalUrlFor(pathname);
  const tags = canonicalUrl
    ? `<link rel="canonical" href="${canonicalUrl}" />\n    <meta property="og:image" content="${SITE_ORIGIN}/word2you-preview.png" />\n    <meta property="og:image:alt" content="Word2you — текст с фото и личный архив" />`
    : '<meta name="robots" content="noindex, nofollow" />';

  return html.replace("</head>", `    ${tags}\n  </head>`);
}

export function buildNotFoundHtml() {
  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Страница не найдена | Word2you</title>
  </head>
  <body>
    <main>
      <h1>Страница не найдена</h1>
      <p><a href="/">На главную</a></p>
      <p><a href="/photo-to-text">Фото в текст</a></p>
      <p><a href="/handwriting-to-text">Рукописный текст</a></p>
    </main>
  </body>
</html>`;
}
