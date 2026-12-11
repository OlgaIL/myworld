function addressKey(text) {
  return String(text || "").replace(/\s/gu, "").replace(/^https?:\/\//iu, "");
}

export function withRecognizedTitle(record) {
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
