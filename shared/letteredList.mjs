const letterLabel = /^([A-Za-z]\))\s+(\S.*)$/u;

export function hasLetteredItems(items) {
  return Boolean(items?.length && items.every(item => letterLabel.test(item)));
}

const itemKey = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export function restoreLetteredLists(content, sourceText) {
  if (!Array.isArray(content?.blocks) || !content.blocks.some(block => block.type === "list")
    || typeof sourceText !== "string" || !sourceText || sourceText.length > 40000) return content;

  const sourceLabels = new Map();
  for (const match of sourceText.matchAll(/(?:^|[^\S\n\r])([A-Za-z]\))[\t ]+([^\r\n]+?)(?=[\t ]+[A-Za-z]\)[\t ]+|\r?$)/gmu)) {
    const key = itemKey(match[2]);
    if (!key) continue;
    const label = match[1];
    if (!sourceLabels.has(key)) sourceLabels.set(key, label);
    else if (sourceLabels.get(key) !== label) sourceLabels.set(key, null);
  }
  if (sourceLabels.size < 2) return content;

  let changed = false;
  const blocks = content.blocks.map(block => {
    if (block.type !== "list" || !Array.isArray(block.items) || block.items.length < 2
      || block.items.some(item => typeof item !== "string") || hasLetteredItems(block.items)) return block;
    const items = block.items.map(item => item.replace(/^(?:[A-Za-z]|\d{1,3})[.)]\s+(?=\S)/u, ""));
    const labels = items.map(item => sourceLabels.get(itemKey(item)));
    if (!labels[0] || !labels.every((label, index) => label && label.charCodeAt(0) === labels[0].charCodeAt(0) + index
      && /^[A-Z]/u.test(label) === /^[A-Z]/u.test(labels[0]))) return block;

    changed = true;
    const restored = { ...block, ordered: false, items: items.map((item, index) => `${labels[index]} ${item}`) };
    delete restored.start;
    return restored;
  });
  return changed ? { ...content, blocks } : content;
}
