import { getDocument, GlobalWorkerOptions, PasswordException, version } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import rendererUrl from "pdfjs-dist/legacy/build/pdf.renderer.min.mjs?url";
import { DOCUMENT_PAGE_LIMIT } from "../../../shared/documentLimits.mjs";

const PDF_SIZE_LIMIT = 10 * 1024 * 1024;
const MAX_PAGE_SIDE = 2000;
const assets = import.meta.env.DEV
  ? `${import.meta.env.BASE_URL}node_modules/pdfjs-dist/`
  : `${import.meta.env.BASE_URL}assets/pdfjs-${version}/`;

GlobalWorkerOptions.workerSrc = workerUrl;
GlobalWorkerOptions.rendererSrc = rendererUrl;

export async function preparePdfPages(file, { signal, onProgress }) {
  if (file.size > PDF_SIZE_LIMIT) {
    throw new Error("Выберите PDF размером до 10 МБ.");
  }

  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  const task = getDocument({
    data,
    cMapUrl: `${assets}cmaps/`,
    iccUrl: `${assets}iccs/`,
    standardFontDataUrl: `${assets}standard_fonts/`,
    wasmUrl: `${assets}wasm/`,
    stopAtErrors: true
  });
  let renderTask;
  let destruction;
  const destroy = () => destruction ??= task.destroy();
  const cancel = () => {
    renderTask?.cancel();
    void destroy().catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });

  try {
    const pdf = await task.promise.catch((error) => {
      if (error instanceof PasswordException) {
        throw new Error("PDF защищён паролем. Загрузите копию без пароля.");
      }
      throw new Error("Не удалось открыть PDF. Проверьте файл и попробуйте снова.", { cause: error });
    });
    if (pdf.numPages === 0) throw new Error("В PDF нет страниц.");
    if (pdf.numPages > DOCUMENT_PAGE_LIMIT) {
      throw new Error(`В одном PDF может быть до ${DOCUMENT_PAGE_LIMIT} страниц. Разделите файл и загрузите части отдельно.`);
    }

    const pages = [];
    const name = file.name.replace(/\.pdf$/i, "").replace(/\p{Cc}/gu, " ").trim().slice(0, 240) || "PDF";
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal.throwIfAborted();
      onProgress(number, pdf.numPages);
      const page = await pdf.getPage(number);
      const canvas = document.createElement("canvas");
      try {
        const { width, height } = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: MAX_PAGE_SIDE / Math.max(width, height) });
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        renderTask = page.render({ canvas, viewport, background: "#ffffff" });
        await renderTask.promise;

        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
        if (!blob?.size || blob.type !== "image/jpeg") throw new Error("JPEG encoding failed");
        pages.push(new File([blob], `${name} — ${number}.jpg`, { type: blob.type }));
      } catch (error) {
        throw new Error(`Не удалось подготовить страницу ${number} PDF.`, { cause: error });
      } finally {
        renderTask = null;
        canvas.width = canvas.height = 0;
        page.cleanup();
      }
    }
    return pages;
  } finally {
    signal.removeEventListener("abort", cancel);
    await destroy();
  }
}
