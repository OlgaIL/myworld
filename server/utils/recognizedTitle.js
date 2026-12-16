function addressKey(text) {
  return String(text || "").replace(/\s/gu, "").replace(/^https?:\/\//iu, "");
}

function getProgramLanguage(block) {
  const lines = block.lines.map(line => line.text.trim());
  if (lines.some(line => /^local\s+\w+\s*=/u.test(line)) && lines.some(line => /^end\)?$/u.test(line))) {
    return lines.some(line => /\bgame\s*:\s*GetService\s*\(|\bInstance\.new\s*\(/u.test(line)) ? "Luau" : "Lua";
  }
  if (lines.some(line => /^(?:async\s+)?def\s+\w+\s*\(/u.test(line)) ||
    (lines.some(line => /^(?:if|elif|else|for|while)\b.*:\s*$/u.test(line)) &&
      lines.some(line => /\b(?:input\s*\(|range\s*\(|print\s*\(f['"])/u.test(line)))) return "Python";
  return "";
}

export function codeReviewTitle(review) {
  const programs = review.blocks.filter(block => block.kind === "program");
  if (!programs.length) return review.blocks[0]?.lines?.length === 1 ? "Короткий код" : "Короткие коды";
  const languages = new Set(programs.map(getProgramLanguage));
  const [language] = languages;
  return languages.size === 1 && language ? `Программный код — ${language}` : "Программный код";
}

export function withRecognizedTitle(record) {
  if (record.title === "Код" && record.code_review?.codeOnly && record.code_review.blocks?.length) {
    const title = codeReviewTitle(record.code_review);
    const suffix = record.display_title?.match(/^Код( \(\d+\))$/u)?.[1] || "";
    return { ...record, title, display_title: title + suffix };
  }
  if (record.title !== "Неразборчивый текст") return record;
  const items = record.document_links?.items || [];
  const source = record.ocr_text || record.clean_text || "";
  const link = items.length === 1 && items[0];
  if (link && [link.text, link.ocrText].some(value => value && addressKey(value) === addressKey(source))) {
    let domain = "";
    try { domain = new URL(`https://${addressKey(link.text)}`).hostname.replace(/^www\./iu, ""); } catch {}
    if (["discord.gg", "discord.com"].includes(domain)) domain = "Discord";
    const title = domain.includes(".") || domain === "Discord" ? `Ссылка на ${domain}` : "Ссылка";
    return { ...record, title, display_title: title,
      ...(record.text_quality === "no_meaningful_text" ? { text_quality: "", ai_notes: "", summary: "" } : {}) };
  }
  const token = source.trim();
  if (!items.length && record.text_quality === "no_meaningful_text" && token.length <= 40
    && /\d/u.test(token) && /\p{L}/u.test(token) && /[^\p{L}\p{N}\s]/u.test(token)
    && !/\p{L}{4,}/u.test(token)) {
    return { ...record, title: "Набор символов", display_title: "Набор символов" };
  }
  return record;
}
