import assert from "node:assert/strict";
import test from "node:test";
import { getDocumentCodeText, getProgramCodeText } from "../src/utils/documentCodeText.js";
import { writeClipboardContent } from "../src/utils/formattedClipboard.js";

test("plain clipboard preserves literal code and mixed content without including the review marks", async () => {
  const program = ['if (Il1 === "O0") {', '\t  print("<>&");', "", "}  "];
  const short = ["O0lI-1a9", "AB28-FK73"];
  const review = { blocks: [
    { kind: "text", text: "Описание" },
    { kind: "program", lines: program.map(text => ({ text, marks: [0] })) },
    { kind: "short", lines: short.map(text => ({ text, prefix: "Код: ", uncertain: true })) }
  ] };
  const writes = [];
  const environment = { navigator: { clipboard: { writeText: async value => writes.push(value) } } };
  for (const block of review.blocks.slice(1)) {
    const lines = block.lines.map(line => line.text);
    for (const text of block.kind === "program" ? [getProgramCodeText(block)] : lines) {
      await writeClipboardContent(text, {}, environment);
    }
  }
  await writeClipboardContent(getDocumentCodeText(review), {}, environment);
  assert.deepEqual(writes, [program.join("\n"), ...short,
    ["Описание", ...program, ...short.map(text => `Код: ${text}`)].join("\n")]);
});
