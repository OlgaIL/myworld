import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const pageUrl = new URL("../src/components/DocumentPage.jsx", import.meta.url);
const reviewUrl = new URL("../src/pages/OcrReviewPage.jsx", import.meta.url);
const resultUrl = new URL("../src/components/DocumentResult.jsx", import.meta.url);
const variantsUrl = new URL("../src/components/DocumentTextVariants.jsx", import.meta.url);

test("ordinary documents and OCR review share the document result", async () => {
  const [pageSource, reviewSource, resultSource, variantsSource] = await Promise.all([
    readFile(pageUrl, "utf8"),
    readFile(reviewUrl, "utf8"),
    readFile(resultUrl, "utf8"),
    readFile(variantsUrl, "utf8")
  ]);

  for (const source of [pageSource, reviewSource]) {
    assert.match(source, /import DocumentResult from "[^"]+\/DocumentResult"/);
    assert.match(source, /<DocumentResult/);
    assert.doesNotMatch(source, /DocumentTextVariants|function TextCorrections|function FormattedContent/);
  }
  assert.match(resultSource, /<DocumentTextVariants/);
  assert.match(reviewSource, /useCopyFeedback\(\)/);
  assert.doesNotMatch(reviewSource, /navigator\.clipboard/);
  assert.match(variantsSource, /Варианты текста/);
  assert.match(variantsSource, /Сделаны замены:/);
  assert.match(variantsSource, /Оформленный вариант доступен после входа/);
});
