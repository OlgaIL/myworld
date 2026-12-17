export const SITE_ORIGIN = "https://word2you.ru";

// Shared by the build prerender, HTTP response and client-side navigation.
export const PUBLIC_PAGE_SEO = Object.freeze({
  "/articles": { title: "Инструкции по распознаванию текста — Word2you", description: "Как скопировать текст с фото, перевести рукопись в печатный вид, перенести скан в Word и подготовить фотографию документа.", file: "articles.html" },
  "/articles/copy-text-from-photo-phone": { title: "Как скопировать текст с фото на iPhone и Android", description: "Пошаговые способы скопировать текст с фотографии на телефоне: Word2you, функции iPhone и Google Фото на Android.", file: "article-phone.html" },
  "/articles/handwriting-to-typed-text": { title: "Как перевести рукописный текст в печатный — Word2you", description: "Как подготовить фото рукописной записи, получить печатный текст и проверить ошибки распознавания.", file: "article-handwriting.html" },
  "/articles/scan-to-word": { title: "Как перенести текст скана в Word — Word2you", description: "Как распознать текст скана и вставить его в Word, проверить результат и сохранить документ.", file: "article-scan.html" },
  "/articles/photograph-document": { title: "Как сфотографировать документ для распознавания текста", description: "Практические советы по съёмке тетради и документа: свет, положение камеры, резкость и проверка снимка.", file: "article-photo.html" },
  "/packages": {
    title: "Цены и пакеты обработок — Word2you",
    description: "Сравните цены и количество обработок в пакетах Word2you для распознавания текста с фото и страниц PDF. Купленные обработки не сгорают.",
    lastModified: "2026-12-08",
    file: "packages.html"
  },
  "/about": {
    title: "О Word2you — текст с фото и личный архив записей",
    description: "Возможности Word2you: печатный и рукописный текст с фото, несколько фотографий, таблицы и личный архив. Начните на телефоне, продолжите на компьютере.",
    file: "about.html"
  },
  "/batch-photo-to-text": {
    title: "Распознать текст с нескольких фото в один документ | Word2you",
    description: "После входа загрузите несколько фото за один раз. Соберите страницы в один документ и скопируйте весь текст или сохраните фото отдельными записями.",
    file: "batch-photo-to-text.html"
  },
  "/table-from-photo": {
    title: "Распознать таблицу с фото и скопировать в Word — Word2you",
    description: "Попробуйте восстановить строки и столбцы таблицы с фотографии. После входа проверьте ячейки по оригиналу и скопируйте результат в Word.",
    file: "table-from-photo.html"
  },
  "/": {
    title: "Фото записи в текст и личный архив — Word2you",
    description: "Загрузите фото записи, получите аккуратно оформленный текст и сохраните его в личном архиве.",
    file: "home.html"
  },
  "/photo-to-text": {
    title: "Скопировать текст с фото онлайн — Word2you",
    description: "Распознайте текст с фото или скриншота и скопируйте результат. После входа — архив, пакетная загрузка фотографий и восстановление таблиц.",
    file: "photo-to-text.html"
  },
  "/photo-to-word": {
    title: "Текст с фото в Word — распознать и скопировать | Word2you",
    description: "Распознайте текст с фото бумажного документа и вставьте его в Word. Попробуйте на одном фото без регистрации.",
    file: "photo-to-word.html"
  },
  "/screenshot-to-text": {
    title: "Скопировать текст со скриншота онлайн | Word2you",
    description: "Загрузите скриншот с телефона или компьютера, распознайте текст и скопируйте его. Первую обработку можно попробовать без регистрации.",
    file: "screenshot-to-text.html"
  },
  "/handwriting-to-text": {
    title: "Распознать рукописный текст с фото онлайн — Word2you",
    description: "Распознайте рукописный текст, конспект или заметку с фотографии. Проверьте, улучшите и сохраните результат в личном архиве Word2you.",
    file: "handwriting-to-text.html"
  }
});
