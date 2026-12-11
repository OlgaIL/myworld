export function getProgramCodeText(block) {
  return block.lines.map(line => line.text).join("\n");
}

export function getDocumentCodeText(review) {
  return review.blocks.map(block => {
    if (block.kind === "text") return block.text;
    if (block.kind === "program") return getProgramCodeText(block);
    return block.lines.map(line => (line.prefix || "") + line.text).join("\n");
  }).join("\n");
}
