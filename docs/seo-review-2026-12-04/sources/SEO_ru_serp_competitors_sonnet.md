# Русская выдача по теме «текст из фото»: кто в топе и чем берёт (снято 2026-12-04, Sonnet 5.5)

Метод: WebSearch (американский поиск, не Яндекс), WebFetch страниц. Файлы не загружались, формы не отправлялись. Ограничения, важные для всего файла:
- Поиск не Яндекс и не российская выдача; позиции в Яндексе и Google.ru могут отличаться.
- Инструмент поиска отдаёт список ссылок без номеров позиций и без отметки «реклама/органика». Порядок в таблице ниже — порядок, в котором ссылки пришли, а не подтверждённые позиции. Слова «топ» читать с этой оговоркой.
- Конкуренты по оформлению разобраны в `UI_competitors_word2you_sonnet.md`; здесь не повторяются (там же есть снимок выдачи Яндекса по «распознать рукописный текст по фото онлайн» от 2026-12-01 — это единственная яндексовская выдача, к ней отсылаю).

## Коротко
1. word2you.ru не встретился ни в одном из 10 основных запросов и 5 дополнительных, ни в одной из 8 прочитанных статей-подборок. Поиск по самому «word2you.ru» вернул нерелевантное (Habr, Яндекс-справка, skyeng) — сайт в этой выдаче не найден (https://habr.com/en/articles/66235/comments — пример нерелевантного).
2. Самые частые в выдаче — не сервисы-инструменты, а статьи и справочные страницы: t-j.ru, lifehacker.ru, timeweb.com/community, unisender.com/blog, skillbox.ru/media, vc.ru, dtf.ru, habr (qna), плюс страницы smallpdf.com и приложения из App Store (OCR-сканеры).
3. Классические инструменты (img2txt, onlineocr, convertio) в моей выдаче сами не показались; они упоминаются внутри статей (lifehacker, unisender, timeweb, t-j). Допущение: в Яндексе они, вероятно, выше (в UI-файле выдача Яндекса их показывает), здесь не проверялось.
4. Запрос «фото в текст» в американской выдаче почти целиком про обратное — «добавить текст на фото» (photoroom, fotor, kapwing, picsart); OCR там нет, одна не относящаяся к делу страница qna.habr. Неоднозначность запроса.
5. Запрос «фото в ворд онлайн» тоже размыт: вставка картинки в Word (t-j, support.microsoft.com), фоторедакторы (canva, kapwing) и конвертеры smallpdf (jpg/png → word). Страницы «фото → оформленный Word» с рукописью и таблицами в топе нет.
6. Рукопись: специализированные страницы — handium.ru (через startpack), rehand.ru (через статью vc.ru), lynote.ai/ru/handwriting-to-text; остальное — подборки про ChatGPT/Gemini/Claude. Нейросети как «конкурент» стоят в большинстве свежих подборок (skillbox 17.08.2026, tenchat, dtf).
7. Чем берут инструменты: отдельные страницы под форматы и задачи (smallpdf, convertio по языкам, handium под 6 задач), длинный SEO-текст под формой (onlineocr, handium ~5–6 тыс. слов, img2txt ~500–600), FAQ (5–23 вопроса), заявление о приватности, «без регистрации» рядом с кнопкой.
8. Блоги: у img2txt блога нет, у convertio на проверенной странице нет, у rehand блог — группа ВКонтакте, у smallpdf есть /ru/blog (много страниц «convert-jpg-to-word/excel» с адресами вида smallpdf.com/ru/blog/...), у handium /blog/ в меню без видимых постов.
9. Цены в рублях на русских сайтах: rehand 249 / 399 / 749 ₽; handium 249 / 490 / 990 ₽ (из UI-файла; на главной при чтении цифр не нашлось, расхождение не проверено); у img2txt, convertio, smallpdf, poyo рублёвых цен на странице нет.
10. Большинство подборок 2025–2026 годов; старые (lifehacker 2010 и 2020) всё ещё в выдаче — места, которые давно не обновлялись.

## Часть 1. Запрос → что в выдаче
Тип: И — инструмент, С — статья/обзор/подборка, П — приложение/магазин, Д — документация/справка, О — не по теме.

| Запрос | Что пришло (в порядке выдачи) | word2you |
|---|---|---|
| распознать текст с фото онлайн | С timeweb.com/ru/community (https://timeweb.com/ru/community/articles/kak-raspoznat-tekst-po-foto-onlayn); П App Store «OCR сканер» (id1588056235); С t-j.ru/list/scanner-txt; С dtf.ru/howto/5251675; С lifehacker.ru/ocr-online; С dtf.ru/howto/5136343; С lifehacker.ru/screenocr; С sport24.ru (2021); qna.habr.com/tag/ocr | нет |
| фото в текст | О photoroom.com/ru/tools/add-text-photo; О fotor.com (edit/add text); О manus.im; П App Store (текст на фото); О picsart; О kapwing; qna.habr.com/q/606671 (вопрос про Telegram-бота). Инструмента OCR нет | нет |
| картинка в текст онлайн | С t-j.ru/list/scanner-txt; С lifehacker.ru/raspoznavanie-teksta; И poyo.ai/ru/free-tools/image-to-text (OCR в браузере); С unisender.com/ru/blog (две копии); С quasa.io (2023); И aitoolsspace.com; И topview.ai/ru/edit-text | нет |
| фото в ворд онлайн | О t-j.ru (вставка картинки в Word); Д support.microsoft.com (вставка картинок); О canva, kapwing (фоторедакторы); И smallpdf.com/ru/blog/convert-jpg-to-word и /png-to-word; Д adobe.com acrobat blog | нет |
| pdf в word распознать | И smallpdf.com/ru/pdf-to-word; С spark.ru; Д support.microsoft.com (открытие PDF в Word); С smallpdf blog; С habr.com/en/articles/923916; С pdf.wondershare.com; П wps.com/feature/pdf-ocr; С dtf.ru/software/5219592; Д microsoft.com/ru-ru/.../convert-pdf-to-word; С hi-tech.mail.ru/review/127667; П App Store; П Google Workspace Marketplace; С lifehacker (word 2013) | нет |
| распознавание рукописного текста онлайн | С vc.ru/id505925 (про rehand.ru); GitHub gist (печатный → рукописный, обратное); И/каталог startpack.ru/application/handium; Д developers.google.com ML Kit; С habr (evernote, комменты); П App Store; научные pdf (donntu, knu) | нет |
| рукописный текст в печатный онлайн | О gist.github (обратное направление); С eldorado.ru/blog; И lynote.ai/ru/handwriting-to-text; С tenchat.ru (топ-8 ИИ-сервисов, 06.2026); С skillbox.ru/media (17.08.2026); П App Store (текст → почерк, обратное); Д Google Workspace (text to handwriting, обратное); С t-j.ru; О lifehacker.ru/pisec (обратное) | нет |
| фото таблицы в excel онлайн | И/С smallpdf.com/ru/blog/convert-jpg-to-excel (и uk-версия); Д support.microsoft.com «Данные из рисунка» (Excel); О support.microsoft.com (обзор таблиц, доступность); О onlyoffice.com (редактор таблиц); С lifehacker (новый Excel для Android); С kimi.com/ru/resources/how-to-convert-images-to-excel | нет |
| распознать текст нейросеть | С skillbox.ru/media; С vc.ru/ai/3018751; С unisender.com (две копии); qna.habr.com/tag/ocr; С timeweb.com; научные pdf (elib.bsu.by); С vokrugsveta.ru (нейросеть для кириллицы); С hi-tech.mail.ru/news/118008 (Smart Engines) | нет |
| ocr онлайн бесплатно | И smallpdf.com/ru/pdf-ocr; С guru99.com/ru; С lifehacker.ru/ocr-online; И wavespeed.ai/ru/free-tools/ocr; П App Store (2 приложения); И sejda (downloads.sejda.com/ru/ocr-pdf); И toolfox.ru/services/rabota-s-pdf/ocr-raspoznavanie; С ixbt.com/live (две записи); С 3dnews.ru/software/online_ocr_services; И poyo.ai/ru/free-tools/ocr; И wps.com/feature (uk-UA); smallpdf (uk) | нет |

Дополнительные запросы (для части 5): «расшифровать почерк врача по фото онлайн», «распознать чек по фото в таблицу онлайн», «расшифровать старые рукописные письма архив онлайн нейросеть», «фото конспекта в текст ворд распознать рукописный конспект», «word2you.ru».

Источник всех строк: ответы WebSearch от 2026-12-04; адреса указаны полностью там, где они приведены в выдаче, остальные — по домену и разделу.

## Часть 2. Сводка: кто встречается чаще
Счёт — по числу из 10 основных запросов (плюс дополнительные там, где отмечено), где домен был в списке ссылок.

| Сайт | Встреч | Тип | Где |
|---|---|---|---|
| t-j.ru (Т—Журнал) | 5 основных + 2 доп. | статья-подборка | https://t-j.ru/list/scanner-txt/ |
| smallpdf.com | 5 | инструмент + блог-страницы | https://smallpdf.com/ru/pdf-ocr , /ru/pdf-to-word , /ru/blog/convert-jpg-to-excel |
| Приложения App Store «OCR сканер» (id1588056235 и др.) | 4 + 3 доп. | приложение | https://apps.apple.com/us/app/ocr-%D1%81%D0%BA%D0%B0%D0%BD%D0%B5%D1%80-%D1%82%D0%B5%D0%BA%D1%81%D1%82%D0%B0-%D0%B8-%D0%BA%D0%BE%D0%BD%D0%B2%D0%B5%D1%80%D1%82%D0%B5%D1%80/id1588056235?l=ru |
| lifehacker.ru | 4 | статьи (2010, 2020) | https://lifehacker.ru/ocr-online/ , /raspoznavanie-teksta/ |
| timeweb.com/ru/community | 2 + 2 доп. | статья | https://timeweb.com/ru/community/articles/kak-raspoznat-tekst-po-foto-onlayn |
| unisender.com/ru/blog | 2 + 1 доп. | статья | https://www.unisender.com/ru/blog/kak-raspoznat-tekst-na-kartinke/ |
| skillbox.ru/media | 2 + 1 доп. | статья | https://skillbox.ru/media/marketing/kak-prevratit-rukopisnyy-tekst-v-pechatnyy-po-foto/ |
| dtf.ru | 2 | статьи-инструкции и программы | https://dtf.ru/howto/5136343-konverter-foto-v-tekst |
| vc.ru | 2 | статьи | https://vc.ru/ai/3018751-neyroset-dlya-raspoznavaniya-teksta-v-skane-onlayn |
| habr.com (статьи, qna, комментарии) | 5 | вопросы/комментарии, не обзоры | https://qna.habr.com/tag/ocr/questions?page=1 |
| poyo.ai | 2 | инструмент (OCR в браузере) | https://poyo.ai/ru/free-tools/image-to-text |
| support.microsoft.com | 3 | справка (Word/Excel) | https://support.microsoft.com/ru-RU/Excel/insert-data-from-picture |
| handium.ru | 0 как сайт; через startpack.ru и в подборках | инструмент | https://handium.ru/ |
| rehand.ru | через vc.ru id505925 и в подборках | инструмент | https://vc.ru/id505925/454528-onlain-raspoznavanie-rukopisnogo-teksta |
| lynote.ai | 1 | инструмент (рукопись) | https://lynote.ai/ru/handwriting-to-text |
| img2txt.com, onlineocr.net, convertio.co | 0 как сайты в моей выдаче; упоминаются в lifehacker, unisender, timeweb, t-j | инструменты | см. карточки |
| Google Lens / Docs, Яндекс Переводчик, ChatGPT, Claude, Gemini | в статьях (t-j, unisender, skillbox, timeweb, dtf) | сервисы/нейросети | см. часть 4 |

Не увидел в этой выдаче: Content AI/ABBYY как отдельную страницу (ABBYY FineReader — только в тексте статей), imagetotext, i2ocr, online-convert (только в тексте unisender).

## Часть 3. Карточки сайтов (прочитано WebFetch)

### img2txt — https://img2txt.com/ru
- Позиционирование: «Распознавание текста OCR. Конвертируй изображение в текст, PDF в Word и JPEG в текст». Бесплатно, без регистрации, 122 языка.
- Title: «Распознать текст онлайн с картинки, pdf или фото - OCR бесплатно»; meta description в прочитанном тексте не видна.
- Отдельные русские страницы: /ru/handwriting-to-text, /ru/pdf-tools, /ru/pdf-tools/to-img, /ru/my-ocr, /ru/faq, /ru/changelog, /ru/about. Страниц «JPG в текст», «PDF в Word» отдельно нет, хотя в H1 они названы.
- Под инструментом: примерно 500–600 слов (оценка), 5 H2, FAQ из 5 вопросов (как конвертировать; форматы и размеры; рукопись; бесплатно ли; языки).
- Блога нет.
- Лимиты: JPG/PNG до 16 МБ, PDF до 32 МБ и 400 страниц (в блоке загрузки 16 МБ — расхождение); обычный режим без суточного лимита; AI-режим 5 страниц в сутки; файлы 14 суток; для AI просят отключить блокировщик рекламы. Рублёвых цен нет.
- Противоречие на странице: в одном месте рукопись не поддерживается, в FAQ AI-режим читает рукописные буквы.

### Convertio OCR — https://convertio.co/ru/ocr/
- Позиционирование: «Распознавание текста (OCR). Онлайн и бесплатно»; сканы и изображения в Word, Excel, PDF, TXT.
- Title: «Бесплатный онлайн инструмент OCR (Распознавание текста) — Convertio»; meta description не видна.
- Страницы под языки: /ru/ocr/chinese/, /ru/ocr/german/, /ru/ocr/dutch/, /ru/ocr/english/, /ru/ocr/french/, /ru/ocr/italian/; цены /ru/ocr/pricing/; форматы /ru/formats/. Страниц под рукопись, таблицы, чеки не видно.
- Под инструментом: только блок «Как распознать текст с изображения?» из трёх шагов и счётчик; развёрнутого текста и FAQ в прочитанном нет. Блога на странице нет.
- Лимиты: 10 страниц без регистрации; входные форматы pdf, jpg, bmp, gif, tiff и др.; выходные docx, xlsx, xls, pptx, searchable pdf, txt, rtf, csv, epub, fb2, djvu. Цен в рублях на странице нет.

### Smallpdf — https://smallpdf.com/ru/pdf-ocr
- Позиционирование: PDF OCR как часть набора PDF-инструментов (сжатие, слияние, перевод, чат с PDF, резюме).
- Title: «ПДФ OCR онлайн бесплатно: распознавание текста в PDF | Smallpdf». Meta description: «Бесплатный онлайн-OCR для PDF: сканы становятся файлами с поиском и выделением текста. Установка не нужна, работает в браузере на любом устройстве.»
- Страницы: /ru/pdf-to-word, /ru/pdf-to-excel, /ru/pdf-to-ppt, /ru/pdf-to-jpg, /ru/jpg-to-pdf, /ru/pdf-scanner, /ru/translate-pdf, /ru/blog; в блоге страницы /ru/blog/convert-jpg-to-word, /png-to-word, /convert-jpg-to-excel, /pdf-to-text.
- Под инструментом: примерно 250–300 слов (оценка), 3 H3, инструкция из 4 шагов, FAQ из 5 вопросов. В H2 ошибка: заголовок «Как сжимать PDF-файлы…» на странице OCR.
- Лимиты: числа не указаны («некоторые ограничения»); в выдаче по Excel: бесплатно по одному файлу, дневные ограничения. Рублёвых цен нет (/ru/pricing).

### Handium — https://handium.ru/
- Позиционирование: «Превратите рукопись в текст за 15 секунд», готовый Word-документ, а не поток текста.
- Title: «Распознать рукописный текст в печатный Word онлайн: расшифровка почерка по фото · Handium»; meta description не видна.
- Страницы под задачи: /raspoznavanie-konspekta/, /raspoznavanie-formul/, /ocr-onlayn/, /raspoznavanie-pdf-v-word/, /rasshifrovka-pocherka-vracha/, /foto-v-excel/. Блог /blog/ в меню (постов не видно).
- Под инструментом: главная примерно 5–6 тыс. слов (оценка), 17 H2, FAQ 23 вопроса, блок «Где Handium пока ошибается», сравнение с другими способами, отзывы.
- Лимиты, цены: из UI-файла (снято 2026-12-01) — 5 токенов при регистрации, первая попытка без регистрации, тарифы 249 / 490 / 990 ₽/мес; при чтении главной сейчас в тексте суммы платных тарифов не видны, только «От 0 ₽», а у rehand указано «От 249 ₽ / 7 дней». Расхождение не проверено.
- Источник сравнения с другими: на главной таблица «Handium vs другие способы» (в тексте видно сравнение с rehand).

### Rehand — https://rehand.ru/
- Позиционирование: «Распознавание рукописного текста онлайн»; «Рехэнд» — ООО, есть блок реквизитов, API.
- Title: «Распознавание рукописного текста онлайн - rehand.ru»; meta description не видна.
- Страницы: /company, /register, /login, /payment?type=basic|extended|ultra; блог — группа ВКонтакте https://vk.com/rehandru; документация на GitHub (kos94ok/rehand).
- Лимиты без регистрации не названы. Цены: Basic 249 ₽ / 7 дней / до 100 листов; Extra 399 ₽ / 14 дней / до 500; Ultra 749 ₽ / месяц / до 1000.
- Текста под инструментом в прочитанном нет (страница лендинг с H2 «Что мы умеем?», «Тарифы», «О компании»).

### PoYo — https://poyo.ai/ru/free-tools/image-to-text
- OCR в браузере, без регистрации, файл не уходит на сервер, 7 языков (русский в списке не назван: английский, китайский, испанский, французский, немецкий, японский, корейский — для русского текста применимость не проверена).
- Title: «Распознать текст с картинки онлайн бесплатно | PoYo». Description: «OCR прямо в браузере: скопируйте текст со скриншота или фото без регистрации. Семь языков, файл не отправляется на сервер, водяных знаков нет.»
- Под инструментом: примерно 400–500 слов (оценка), FAQ 4 вопроса, ссылки на свои бесплатные инструменты (/ru/free-tools/…). Лимитов и цен нет.

### Не вошло в карточки
OnlineOCR — разобран в UI-файле (https://www.onlineocr.net/ru/): главная — длинный SEO-текст, лимит 5 файлов в час гостю, блог с датами 2026.

## Часть 4. Статьи-подборки (места для упоминания)
Во всех прочитанных word2you не упомянут.

| # | Название | Площадка | Дата | Автор | Что рекомендуют | Адрес |
|---|---|---|---|---|---|---|
| 1 | Как превратить рукописный текст в печатный по фото | skillbox.ru/media | 17.08.2026 | Екатерина Мартынова | ChatGPT, Gemini, Алиса AI, Perplexity, DeepSeek, Qwen; Google Lens, Apple Notes, PenToPrint, OneNote, MyScript; ReHand, Handium, Linnk AI, Readiris; FineReader, ContentReader, Yandex Vision OCR, NAPS2 | https://skillbox.ru/media/marketing/kak-prevratit-rukopisnyy-tekst-v-pechatnyy-po-foto/ |
| 2 | Как перевести изображение в текст: 8 сервисов для распознавания фото | t-j.ru (Т—Ж) | 15.05.2026 | Дмитрий Кузьмин, Мария Беликова | CamScanner, Online OCR, Go4convert, iScanner, Anytools.pro, Яндекс Переводчик, Google Документы, Заметки/Фото | https://t-j.ru/list/scanner-txt/ |
| 3 | Генератор рукописного текста в печатный: топ-8 лучших ИИ-сервисов на 06.2026 | tenchat.ru | дата не указана («5 месяцев назад» от 2026-12-04, в заголовке 06.2026) | Юлия Осина (PR-менеджер) | Study24 AI, ChatGPT, Perplexity, Gemini, Deepseek, Claude, YandexGPT, Mistral | https://tenchat.ru/media/5571449-generator-rukopisnogo-teksta-v-pechatniy-top8-luchshikh-iiservisov-na-062026 |
| 4 | Фото в текст онлайн-конвертер: как ИИ превращает картинку… в 2026 году | dtf.ru | 19 июня (год не указан, в заголовке 2026) | канал Umnik AI | Umnik.AI, ChatGPT, Claude, Gemini | https://dtf.ru/howto/5136343-konverter-foto-v-tekst |
| 5 | Как распознать текст на картинке | unisender.com/ru/blog | 27.11.2024 | Натали Азаренко | Google Lens, Google Docs, Яндекс Картинки, ChatGPT, Claude, Convertio, Aspose, «Цифра Р», Online-convert, «Фото в текст» | https://www.unisender.com/ru/blog/kak-raspoznat-tekst-na-kartinke/ |
| 6 | Как перевести PDF в Word: 10 бесплатных инструментов конвертации | hi-tech.mail.ru | 13.06.2025 | Антон Соколов | Smallpdf, ILovePDF, PDFtoWord, OnlineOCR, Sejda; PDFelement, Master PDF Editor, PDFsam, Sejda Desktop, Readiris | https://hi-tech.mail.ru/review/127667-kak-perevesti-pdf-v-word/ |
| 7 | 7 инструментов для распознавания текста онлайн и офлайн | lifehacker.ru | 16.12.2020 | Max Volotsky | Office Lens, Adobe Scan, FineReader, Online OCR, img2txt, OneNote, Readiris | https://lifehacker.ru/raspoznavanie-teksta/ |
| 8 | Как распознать текст онлайн | lifehacker.ru | 10.03.2010 | Игорь Емельянов | Free Online OCR, Onlineocr; в комментариях FineReader, img2txt.com (2015) | https://lifehacker.ru/ocr-online/ |
| 9 | Как распознать текст по фото онлайн (Claude, Gemini, Free Online OCR, IMGocr, Convertio) | timeweb.com/ru/community | 24.01.2025 | Виктор Бухтеев | Claude, ChatGPT, Gemini, ocr.best, imgocr.com, Convertio | https://timeweb.com/ru/community/articles/kak-raspoznat-tekst-po-foto-onlayn |
| 10 | Нейросеть для распознавания текста в скане онлайн | vc.ru (аккаунт AILOLA AI) | 8 июля (год не указан) | без автора; ссылки на ranvik.ru | ranvik.ru, Word, Google Docs, Excel | https://vc.ru/ai/3018751-neyroset-dlya-raspoznavaniya-teksta-v-skane-onlayn |

Не прочитано, но в выдаче: vc.ru/id505925 «Онлайн распознавание рукописного текста» (про rehand; дата не получена) — https://vc.ru/id505925/454528-onlain-raspoznavanie-rukopisnogo-teksta ; eldorado.ru/blog «Как перевести рукописный текст в печатный: 5 программ…»; 3dnews.ru/software/online_ocr_services (401 при чтении); ixbt.com/live «Лучшие бесплатные OCR-сервисы…»; dtf.ru/software/5219592.
Наблюдения: в свежих подборках (2026) всё больше нейросетей-ассистентов и мало «сайтов-конвертеров в Word»; из специализированных рукописных только ReHand, Handium (skillbox) и Linnk AI. Размещённые материалы вроде vc.ru от аккаунта AILOLA выглядят как продвижение одного сервиса (допущение по тексту).

## Часть 5. Слабо занятые темы (наблюдения по выдаче)
- «фото в текст» — выдача американского поиска полностью про обратную задачу (добавить текст на фото): photoroom, fotor, picsart, kapwing, manus.im. Страницы OCR нет. Источник: поиск «фото в текст» от 2026-12-04. Допущение: в Яндексе иначе.
- «фото в ворд онлайн» — вперемешку: вставка картинки в Word (t-j, support.microsoft.com), фоторедакторы (canva, kapwing), конвертеры smallpdf (jpg → word). Специализированной страницы «фото в Word с сохранением форматирования/рукопись» нет.
- Почерк врача — в топе новости и общие статьи: uteka.ru/articles/fakty/pocherk-u-vrachei, incrussia, techinsider, sostav.ru (расшифровка анализов), Google-прототип 2022, vokrugsveta; инструмента-страницы нет. Исключение: у handium есть /rasshifrovka-pocherka-vracha/, но в выдаче по этому запросу он не показался.
- Старые письма и архивы — выдача: «Поиск по архивам» Яндекса (lifehacker, naked-science: свои документы добавить нельзя), habr-статья про manuscript-ocr (библиотека, нужен код), новости про берестяные грамоты (rambler), Ватикан (securitylab). Инструмента «загрузил скан письма — получил текст» для русской дореформенной рукописи нет (кроме Transkribus, англоязычного).
- Чеки в таблицу — выдача: checkroi.ru/blog (Qwen3-VL), надстройка Img2Sheet для Google Таблиц, статьи timeweb, smallpdf, habr-комментарии 2016 года. Русской страницы-инструмента «чек в Excel» нет.
- Фото таблицы в Excel — страницы smallpdf blog, справка Microsoft «Данные из рисунка», kimi.com/ru/resources; русскоязычного специализированного инструмента нет (у handium есть /foto-v-excel/, в этой выдаче не появился).
- Рукописные конспекты — выдача: общие подборки (t-j, skillbox, timeweb), приложения App Store, Google Docs «распознать текст»; в тексте ответа поиска нет специализированной страницы «конспект → документ» (у handium /raspoznavanie-konspekta/, в выдаче не показалась).
- Реквизиты из документов — отдельным запросом не проверялось (см. «Не проверено»).

## Не проверено
- Позиции в Яндексе и российской Google-выдаче (только американский поиск, номеров позиций нет).
- Реклама против органики: инструмент поиска их не различает.
- Мета-description: у img2txt, convertio, handium, rehand в прочитанном тексте не видны (WebFetch отдаёт текст, а не head).
- Внутренние страницы: handium /ocr-onlayn/, /foto-v-excel/, /raspoznavanie-konspekta/, rehand, lynote, startpack не открывались; onlineocr в этом проходе не читался (см. UI-файл).
- Цены handium (расхождение между UI-файлом и сегодняшним чтением).
- Подборки 3dnews (401), ixbt, eldorado, vc.ru id505925, dtf 5251675 не читались до конца; даты и упоминание word2you там не проверены.
- Запрос «реквизиты из документов/счёта», «ИИ почерк архив», Google.ru/Bing, мобильная выдача, объём трафика/авторитет доменов — не проверялись.
- Блог img2txt, convertio, poyo: отсутствие блога установлено только по прочитанной странице.
