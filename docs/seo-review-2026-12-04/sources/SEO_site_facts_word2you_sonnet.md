# SEO word2you.ru — факты (снято 2026-12-04)

Метод: curl сырого HTML (без JS), разбор скриптом (регулярки по title/meta/h1/h2/og, слова = текст вне script/style). Копия кода OlgaIL/myworld — только чтение. Источник каждого факта: URL запроса (https://word2you.ru + путь) или файл кода.

## Коротко
1. `robots.txt` и `sitemap.xml` есть (200). Sitemap: 11 адресов, без lastmod/priority (https://word2you.ru/sitemap.xml).
2. Закрыты в robots: /account, /admin-control, /documents/, /guest-documents/, /api/, /admin-api/, /auth/, /logout. Ссылка на Sitemap указана (https://word2you.ru/robots.txt).
3. Это SPA (React, один JS-бандл), НО для 6 страниц сервер отдаёт готовый HTML с текстом: /, /about, /photo-to-text, /handwriting-to-text, /batch-photo-to-text, /table-from-photo. Свои title/description/canonical/og у каждой (`server/seo.js:86-101`, `client/src/publicPageSeo.js`; проверено curl).
4. Остальные 5 адресов из sitemap (/packages, /terms, /privacy, /consent, /requisites) в сыром HTML — пустая оболочка (`<div id="root"></div>`, ~12 слов, нет h1/h2), и у них ОДИНАКОВЫЕ title «Преобразуй Фото в текст и личный архив записей | Word2you Ваши Записи» и description. Текст появляется только после JS.
5. Объём текста в сыром HTML: лендинги 315–641 слов, главная 109 слов, /about 330.
6. JSON-LD / микроразметки нет нигде (в т.ч. FAQ-блок на /photo-to-text без FAQPage-разметки). og:image нет ни на одной странице. twitter-тегов нет.
7. Несуществующий адрес даёт настоящий 404 с `noindex, nofollow` и заголовком «Страница не найдена | Word2you». http→https, www→без www: 301. /about/ → 301 /about. /ABOUT → 404 (регистр различается). /index.html → 200 (оболочка).
8. Блога, статей, отдельных FAQ-страниц нет. Контент: 4 тематических лендинга + /about; примеры до/после (картинки) на /about, /photo-to-text, /handwriting-to-text, /batch-photo-to-text.
9. Индексация (США-поиск, ограничение): `site:word2you.ru`, `word2you.ru`, `"word2you" фото в текст` — ни одной страницы сайта в выдаче; упоминаний на других площадках не найдено.
10. Вес: HTML ~134–150 КБ сырой (≈33 КБ gzip у главной), из них большая часть — встроенный CSS (`<style data-word2you-replay-css>`). JS-бандл один, /assets/index-UgblIN7p.js, 680 223 байта, при запросе с gzip размер не уменьшился (сжатия JS нет), `Cache-Control: public, max-age=0`. Время ответа главной ~0,2 с.
11. В HTML главной есть метка google-site-verification (подтверждение в Google Search Console); Яндекс-метки нет (в сыром HTML главной не найдено).

## Таблица страниц (сырой HTML)
| Адрес | title | description | h1 | слов | Примечание |
|---|---|---|---|---|---|
| / | Фото записи в текст и личный архив — Word2you | Загрузите фото записи, получите аккуратно оформленный текст и сохраните его в личном архиве. | 1: «Фото записи — в текст и личный архив» | 109 | h2 нет; canonical https://word2you.ru/; ссылки только на /about, /packages, /terms, /privacy, /consent, /requisites |
| /about | О Word2you — текст с фото и личный архив записей | Возможности Word2you: печатный и рукописный текст с фото, несколько фотографий, таблицы и личный архив. Начните на телефоне, продолжите на компьютере. | 1: «Текст с фото и личный архив записей» | 330 | 8 h2; 3 img с alt |
| /photo-to-text | Скопировать текст с фото онлайн — Word2you | Распознайте текст с фото или скриншота и скопируйте результат. После входа — архив, пакетная загрузка фотографий и восстановление таблиц. | 1: «Распознайте текст с фото и скопируйте результат» | 598 | 8 h2; 2 img с alt |
| /handwriting-to-text | Распознать рукописный текст с фото онлайн — Word2you | Распознайте рукописный текст, конспект или заметку с фотографии. Проверьте, улучшите и сохраните результат в личном архиве Word2you. | 1: «Переведите рукописный текст с фото в печатный» | 641 | 8 h2; 3 img с alt; самая «тяжёлая» по тексту |
| /batch-photo-to-text | Распознать текст с нескольких фото — Word2you | После входа загрузите несколько фото страниц за один раз. Каждое изображение обрабатывается по очереди и сохраняется отдельной записью с текстом и исходным фото. | 1: «Несколько фото страниц — в текст за одну загрузку» | 315 | 5 h2; 3 img с alt; ссылки вида /?intent=batch&placement=… |
| /table-from-photo | Распознать таблицу с фото и скопировать в Word — Word2you | Попробуйте восстановить строки и столбцы таблицы с фотографии. После входа проверьте ячейки по оригиналу и скопируйте результат в Word. | 1: «Таблица с фото — в строки и столбцы» | 327 | 4 h2; картинок нет; ссылка /?intent=tables |
| /packages | (общий) Преобразуй Фото в текст и личный архив записей \| Word2you Ваши Записи | (общий) Загрузите фото записи, получите аккуратно оформленный текст и сохраните его в личном архиве. | нет | 12 | пустая оболочка, canonical свой |
| /terms | (общий, как /packages) | (общий) | нет | 12 | пустая оболочка, canonical свой |
| /privacy | (общий) | (общий) | нет | 12 | то же |
| /consent | (общий) | (общий) | нет | 12 | то же |
| /requisites | (общий) | (общий) | нет | 12 | то же |
| /account | (общий) | (общий) | нет | 12 | `noindex, nofollow`, canonical нет; в sitemap не входит |
| (404) /no-such-page-xyz | Страница не найдена \| Word2you | нет | 1: «Страница не найдена» | 15 | HTTP 404, noindex, 575 байт |

Общее у всех: `<html lang="ru">`, og:type=website, og:site_name=Word2you, og:title/description/url (на оболочках og:url без «/» в конце и без вариантов по странице: https://word2you.ru). Источник: curl каждого адреса.

## 1. robots.txt и sitemap.xml
- robots.txt (200, 222 байта): `User-agent: *`, 8 Disallow (список выше), `Sitemap: https://word2you.ru/sitemap.xml`. Host/Crawl-delay нет. Сырой ответ: https://word2you.ru/robots.txt
- sitemap.xml (200, 714 байт, application/xml): 11 `<url><loc>`: /, /photo-to-text, /handwriting-to-text, /batch-photo-to-text, /table-from-photo, /about, /packages, /terms, /privacy, /consent, /requisites. Без lastmod. Формируется кодом (`server/seo.js:~70-84`). Источник: https://word2you.ru/sitemap.xml
- Оба файла отдаёт Express (заголовок X-Powered-By: Express) за nginx 1.30.6.

## 2. Список публичных страниц
- Индексируемые (11, как в sitemap): см. таблицу. Служебные закрытые: /account, /documents/:name, /guest-documents/:id, /admin-control* (`client/src/AppShell.jsx:39-91`, `server/seo.js:32-35`).
- Страниц под отдельные форматы/языки (PDF, Word, английский и т. п.) нет; обнаружены только 4 тематических лендинга. Блога/статей/FAQ-страниц нет (в sitemap и внутренних ссылках не найдено).
- Перелинковка: на 5 промо-страницах ссылки на /about, три других лендинга, /packages и юридические страницы (из HTML ссылок). Главная ссылается только на /about, /packages и юр. страницы — на посадочные /photo-to-text и др. с главной ссылок нет (из сырого HTML; в отрисованной главной тоже по описанию UI в `UI_site_word2you_sonnet.md` п.1: шапка «О проекте»/«Вход»). На посадочные ведут блоки с /about и ссылки между посадочными.

## 3. SPA или готовый HTML
- Сырой HTML главной и 5 лендингов содержит `<h1>`, h2 и текст сразу (этап пререндера/подстановки: `server/seo.js` `prerenderFileFor`, `injectSeoHead`; `client/scripts/build.mjs`). Подтверждено curl.
- Для /packages, /terms, /privacy, /consent, /requisites, /account сервер отдаёт «пустой» index.html (`<div id="root"></div>`) с общим title/description и подставленным canonical (или noindex для /account). Текст — только после выполнения JS. Допущение: Google и Яндекс выполняют JS и увидят текст, но title/description в сниппете у этих пяти страниц будут общими.
- Title разных страниц одинаков только у «оболочечных» (6 страниц, включая /account); у шести пререндеренных — уникальный.
- Описание страницы /: title «Фото записи в текст…» отличается от общего шаблона оболочки.

## 4. Статус-коды и редиректы (curl, `-w %{http_code}`)
- http://word2you.ru/ → 301 https://word2you.ru/
- https://www.word2you.ru/ → 301 https://word2you.ru/
- http://www.word2you.ru/ → 301 https://word2you.ru/
- https://word2you.ru/about/ → 301 https://word2you.ru/about
- https://word2you.ru/ABOUT → 404; /index.html → 200; /no-such-page-xyz → 404 (настоящий 404 с noindex).
- Страница 404 содержит ссылки «На главную», «Фото в текст», «Рукописный текст» (по `UI_site_word2you_sonnet.md` п.3).

## 5. Контент
- Есть: лендинги под задачи (печатный текст, рукопись, несколько фото, таблица), /about со списком возможностей, примеры «до/после» (картинки в /handwriting-examples/…, /photo-text-examples/…, с alt-текстами на русском), FAQ-раздел «О распознавании текста с фото» на /photo-to-text (h2, без разметки FAQPage).
- Нет: блог, статьи, инструкции отдельными страницами, отзывы, страницы по форматам (Word/PDF/Excel) и языкам, цены в индексируемом виде (/packages — оболочка).
- Источники: сырой HTML страниц; список маршрутов `client/src/AppShell.jsx`.

## 6. Индексация (WebSearch, только американский поиск — ограничение)
- `site:word2you.ru` — 12 результатов, ни одного с word2you.ru (skyeng.ru, yandex.ru support, habr.com и др.). Оператор site: мог не поддерживаться инструментом.
- `word2you.ru` — страницы сайта нет; нерелевантные (rusvectores.org, skyeng.ru, habr.com).
- `"word2you" фото в текст` — нет; похожие сервисы (приложение «Фото в текст» в App Store, Яндекс Картинки).
- Упоминаний на других площадках не найдено. Это не доказывает, что сайт не в индексе Яндекса/Google России (инструмент не показывает российскую выдачу).

## 7. Скорость и вес (только из curl)
- Главная: 136 509 байт сырой, 33 494 байта по gzip; /about 142 277; /photo-to-text 146 095; /handwriting-to-text 150 204; оболочки ~133,7 КБ (в основном встроенный CSS).
- JS: один файл /assets/index-UgblIN7p.js, 680 223 байта, без gzip-сжатия (запрос с Accept-Encoding: gzip вернул тот же размер), Cache-Control: public, max-age=0 (кэш по ETag, без долгого max-age). Тип text/javascript.
- Шрифт Marck Script тянется с Google Fonts (preconnect в HTML).

## Не проверено
- Реальное состояние индекса в Яндексе и Google РФ (нужны Вебмастер/GSC или российская выдача).
- Отрисованный DOM оболочек (/packages, /terms и др.) после JS — H1 и текст, есть ли у них h1.
- Размер и формат картинок, CLS, Core Web Vitals, мобильная скорость.
- Заголовки ответа для картинок и CSS; HTTP/2; кэширование HTML.
- Текст юридических страниц; hreflang (в сыром HTML не найден, но целенаправленно не искал); Яндекс.Метрика/GA-счётчики в сыром HTML (поиска по ним не делал).
- Полные списки h2 по handwriting-to-text (обрезан последний пункт при выводе).
