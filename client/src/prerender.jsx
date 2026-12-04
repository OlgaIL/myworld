import { PassThrough } from "node:stream";
import React from "react";
import { renderToPipeableStream } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import AppShell from "./AppShell";

export function renderPage(pathname) {
  return new Promise((resolve, reject) => {
    const stream = new PassThrough();
    let html = "";
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => { html += chunk; });
    stream.once("end", () => resolve(html));
    stream.once("error", reject);

    const render = renderToPipeableStream(
      <React.StrictMode><StaticRouter location={pathname}><AppShell /></StaticRouter></React.StrictMode>,
      { onAllReady: () => render.pipe(stream), onError: reject }
    );
  });
}
