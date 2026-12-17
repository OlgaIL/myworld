# Факты об интерфейсе Word2you из кода (только чтение)

Корень: копия репозитория OlgaIL/myworld. Ниже пути относительно корня. Вызовов инструментов: ~25 из 45.

## 1. Страницы и маршруты клиента

Роутер: `client\src\AppShell.jsx:39-91` (`<Routes>`), импорты страниц `AppShell.jsx:8-22`.

| Адрес | Компонент (файл:строка маршрута) | Назначение |
|---|---|---|
| `/` | `App` в `AuthProvider` (`AppShell.jsx:67-74`) | главная, загрузка фото |
| `/documents/:documentName` | `App` (`AppShell.jsx:75-82`) | открыть документ |
| `/guest-documents/:guestDocumentId` | `App` (`AppShell.jsx:83-90`) | гостевой документ |
| `/account` | `AccountPage` в `AuthProvider` (`AppShell.jsx:42-49`) | личный кабинет |
| `/packages` | `PackagesPage` в `AuthProvider` (`AppShell.jsx:56-63`) | пакеты оплаты |
| `/about` | `AboutPage` (`AppShell.jsx:50`) | «О проекте» / все возможности |
| `/photo-to-text` | `PhotoToTextLanding` (`AppShell.jsx:52`) | промо: фото в текст |
| `/handwriting-to-text` | `HandwritingToTextLanding` (`AppShell.jsx:51`) | посадочная: рукопись с фото |
| `/batch-photo-to-text` | `FeatureLanding kind="batch"` в `AuthProvider` (`AppShell.jsx:53`) | промо: несколько фото |
| `/table-from-photo` | `FeatureLanding kind="tables"` (`AppShell.jsx:54`) | промо: таблица с фото |
| `/terms` | `TermsPage` (`AppShell.jsx:55`) | условия |
| `/privacy` | `PrivacyPage` (`AppShell.jsx:64`) | конфиденциальность |
| `/consent` | `ConsentPage` (`AppShell.jsx:65`) | согласие |
| `/requisites` | `RequisitesPage` (`AppShell.jsx:66`) | реквизиты |
| `/admin-control` | `AdminPage` (`AppShell.jsx:40`) | админка |
| `/admin-control/ocr-check` | `OcrReviewPage` (`AppShell.jsx:41`) | проверка OCR |

Посадочные и промо:
- Промостраницы (5 адресов из `PromoRelatedLinks.jsx:5-9`): `/photo-to-text`, `/handwriting-to-text`, `/batch-photo-to-text`, `/table-from-photo`, `/about`.
- Посадочная (отдельная вёрстка, не FeatureLanding): `/handwriting-to-text` — `HandwritingToTextLanding.jsx`.
- Шаблон FeatureLanding (`client\src\pages\FeatureLanding.jsx`) обслуживает два промо: batch и tables (`AppShell.jsx:53-54`, `FeatureLanding.jsx:22`).
- Общий блок ссылок между промо: `client\src\components\PromoRelatedLinks.jsx:4-10`.
- Шапка промо FeatureLanding: `FeatureLanding.jsx:12` (ссылки «О проекте», «Фото в текст», «Рукопись», «Несколько фото», «Таблицы»).

## 2. Главная страница

- Для адреса `/` без данных сессии (`App.jsx:395`): `PublicHomePreview` (`client\src\components\PublicHomePreview.jsx:7-15`).
- Состав по порядку (`PublicHomePreview.jsx:9-13`): `<main class="page">` → `AppHeader` (logo-ссылка отключена, `logoLinkEnabled={false}`) → `GuestHome` → `PageFooter`.
- `GuestHome` (`client\src\components\GuestHome.jsx:72-155`), блоки по порядку:
  1. `section.guest-shell` → `div.guest-hero` (`:72-73`).
  2. Заголовок и текст (`:74-80`).
  3. Зона загрузки `UploadZone` (`:82-93`), если `uploadAllowed`.
  4. Строка «После входа…» (`:94-98`).
  5. `LegalConsentText` (`:99`).
  6. `GuestLimitNotice` при запрете загрузки (`:101-102`).
  7. Блок ошибки (`:104-115`).
  8. Счётчик «Гостевой режим» (`:117`).
  9. Список гостевых документов или «Проверяем запись...» (`:119-123`).
  10. Блок входа `guest-login-cta` с кнопками провайдеров (`:146-151`).
- Главный заголовок (`GuestHome.jsx:75`): «Фото записи — в текст и личный архив».
- Подзаголовок (`GuestHome.jsx:76-79`): «Загрузите фото с телефона, получите текст и после входа сохраните запись вместе с исходным фото. Откройте и редактируйте её на компьютере.»
- Заголовок зоны загрузки (`GuestHome.jsx:84`): «Перетащите сюда фото записи или выберите файл».
- Описание зоны (`GuestHome.jsx:85`): «Распознаем текст и оформим результат. После входа сохраните его в личном архиве».
- Кнопка зоны загрузки (`GuestHome.jsx:86`): «Выбрать фото».
- Подпись под зоной (`GuestHome.jsx:87`): «Обработка без регистрации» или «До N обработок без регистрации».
- Строка после входа (`GuestHome.jsx:96-97`): «После входа доступны бесплатные обработки» либо «После входа — ещё N бесплатно», далее «и пакетная загрузка фотографий».
- Текст входа (`GuestHome.jsx:147`): «Войдите, чтобы сохранить текст и исходное фото в личном архиве и открыть их на компьютере.»
- Кнопки входа: `AuthProviderButtons` (`GuestHome.jsx:109`, `:149`). Подписи провайдеров (`client\src\config\authProviders.js:2-6`): «Войти через Google», «Войти через Яндекс», «Войти через VK ID», «Войти через Сбер ID», «Войти через МТС ID».
- Шапка главной (`AppHeader`): в `PublicHomePreview.jsx:10` — без ссылок-провайдеров (`authProviders={[]}`).

## 3. Дизайн-переменные, цвета, шрифты, скругления, тени

Главный файл стилей: `client\src\index.css` (≈4300+ строк). Дополнительно: `client\src\App.css` (стили только для шаблонного логотипа, `App.css:1-43`), и отдельные `*.css` в `client\src\components\` и `client\src\pages\`.

CSS-переменные:
- Объявлена одна: `--logo-script-font: "Marck Script", "Segoe Print", "Segoe Script", cursive;` (`index.css:8`).
- Других `--*` в `:root` нет (`index.css:5-10`). Цвета заданы hex-значениями напрямую.

Основные цвета:
- Фон по умолчанию: `#fff` (`index.css:7`); текст по умолчанию: `#1f2937` (`index.css:6`).
- Фон лендингов: `#fbfcf8`, текст лендинга `#14213d` (`index.css:19-20`).
- Логотип: `#111827` (`index.css:53`); скрипт-логотип `#333377` (`index.css:62`).
- Акцент-кнопка лендинга (`.landing-button--primary`): фон `#14213d`, текст `#fff` (`index.css:94-98`); обычная `.landing-button`: рамка и текст `#14213d`, скругление 8px (`index.css:81-92`).
- Кнопка входа `.auth-button`: фон `#2563eb`, hover `#1d4ed8` (`index.css:1616-1623`).
- Зона загрузки `.upload-zone`: пунктирная рамка `#a9bfea`, фон градиент `#f8fbff`→`#f3f7ff`, текст `#1f2937` (`index.css:3280-3290`); hover: рамка `#6f96e8`, фон `#f0f6ff` (`index.css:3296-3299`).
- Кнопка в зоне `.upload-zone__button`: рамка `#b8cdf5`, текст `#1d4ed8`, фон `#fff` (`index.css:3355-3368`).
- Заголовок гостевого hero: `#172033` (`index.css:3264`).
- Прочие часто встречаются: `#101828`, `#667085`, `#4b5565`, `#28745a` (зелёный акцент), `#394f91`, `#f8fafc`.

Шрифты:
- Базовый: `font-family: Arial, sans-serif;` (`index.css:9`).
- Скриптовый логотип: «Marck Script» — подключён через Google Fonts в `client\index.html:8-10` (`<link href="https://fonts.googleapis.com/css2?family=Marck+Script&display=swap">`).
- Рукописный стиль: `font-family: "Segoe Print", "Comic Sans MS", cursive;` (`index.css:4334`, контекст не проверялся).
- `font-family: inherit` для кнопок и зоны загрузки (`index.css:5710`, `:5769`).

Скругления:
- Зона загрузки: 18px (`index.css:3288`).
- Кнопка зоны загрузки: 10px (`index.css:3363`).
- Кнопка лендинга: 8px (`index.css:88`).
- Остальные значения: `border-radius` встречается в `index.css` 211 раз в сумме с transition/animation/box-shadow (grep count); отдельно не выписывались.

Тени:
- Зона загрузки при hover: `0 10px 28px rgba(37, 99, 235, 0.08)` (`index.css:3299`).
- Кнопка зоны загрузки: `0 3px 10px rgba(37, 99, 235, 0.08)` (`index.css:3368`).

## 4. Анимации и эффекты

Keyframes (все найденные):
- `logo-spin` — вращение логотипа, только при `prefers-reduced-motion: no-preference` (`client\src\App.css:21-34`).
- `handwriting-scan`, `handwriting-carousel-in`, `handwriting-line-grow`, `handwriting-line-grow-down`, `handwriting-draw-arrow`, `handwriting-fade-in`, `handwriting-result-reveal`, `handwriting-stage-reveal` — `client\src\index.css:1142-1201`; отключаются в `index.css:1208` (`prefers-reduced-motion: reduce`).
- `spin` — `client\src\index.css:3895`.
- `gallery__upload-spinner` отключается при reduced motion: `client\src\components\DocumentUploadProgress.css:22`.

Transition: в `index.css` 211 совпадений по `border-radius|box-shadow|transition|animation` (grep count), примеры: `index.css:3293` (upload-zone: border-color, background-color, box-shadow 160ms ease).

JS-эффекты:
- Появление секций через `IntersectionObserver`: `client\src\pages\HandwritingToTextLanding.jsx:139-144`.
- Плавная прокрутка/скролл при переходах между промо: `client\src\components\PromoNavigationScroll.jsx` (подключён в `AppShell.jsx:23,36`); детали в `docs\DEPLOY_PROMO_SCROLL_2026_10_30.md`.
- `requestAnimationFrame` и `matchMedia("(prefers-reduced-motion: reduce)")`: `client\src\components\GuestHome.jsx:59-60`.
- Плавающая анимация в `CookieNotice.jsx:11` (`requestAnimationFrame`).

Библиотек анимации в `client\package.json` нет (`client\package.json:13-29`).

## 5. Marketing и docs: промо, посадочные, функции

Папка `marketing`: содержит только `reference\direct-general-control-2026-11-06\` (материалы Директа) и `reports\batch-promo-development-2026-11-07.md`. Описаний страниц-посадочных в `marketing` не найдено.
- `marketing\reports\batch-promo-development-2026-11-07.md:1` — «Пакетное промо: локальная разработка 7 ноября 2026».
- `marketing\reports\batch-promo-development-2026-11-07.md:57-58` — затронуты `client/src/pages/FeatureLanding.jsx` и новый `client/src/components/BatchPromoActions.jsx`: «согласованные CTA и учёт кликов».
- `marketing\reports\batch-promo-development-2026-11-07.md:154-155` — события аналитики `batch_promo_cta_click` и `account_batch_selected`.

Папка `docs`:
- `docs\DEPLOY_PROMO_FEATURES_2026_10_25.md:9` — промо `/about`, `/photo-to-text` и `/handwriting-to-text`.
- `docs\DEPLOY_PROMO_FEATURES_2026_10_25.md:19` — «Таблица на промо — подписанная схема; реальная пара «фото → результат» ещё нужна».
- `docs\DEPLOY_PHOTO_TEXT_EXAMPLE.md:1` — «Общая публикация: промостраница и Microsoft Clarity».
- `docs\DEPLOY_PHOTO_TEXT_WITHOUT_RECIPE_VIDEO.md:11` — у футера промостраницы отступ 24 px; рукописная посадочная 32 px.
- `docs\DEPLOY_PROMO_SCROLL_2026_10_30.md:10` — `PromoNavigationScroll` при переходе между промо открывает верх страницы.
- `docs\DEPLOY_PROMO_SCROLL_2026_10_30.md:28` — каждому из пяти URL промо отдельный HTML пререндера, title и описание.
- `docs\PROMO_SEO_REVIEW_2026_10_19.md:1` — «Промо и SEO — 19 октября 2026».
- `docs\TABLE_GUEST_FLOW.md:7` — промо `/table-from-photo` передаёт `/?intent=tables`.
- `docs\ROADMAP.md:26` — «Пакетное промо и интерфейс загрузки — локально 9 ноября 2026».
- `docs\ROADMAP.md:99` — «чёрная заливка CTA на feature-промо заменена светлой кнопкой с рамкой».
- `docs\ROADMAP.md:364` — незавершён рефакторинг главной: вынос гостевого сценария.
- `docs\RELEASE_LIMITS_2026_11_09.md:14` — в выпуске: главная, «О проекте», рукописный лендинг, CTA после результата.
- `docs\CLARITY.md:203` — чистые URL промостраниц разрешены, UTM/query/hash не должны ломать режим.

Ключевые функции из текстов промо (client):
- Фото в текст: `PhotoToTextLanding.jsx:77` — «Распознайте текст с фото и скопируйте результат»; CTA `:84` «Перейти к загрузке фото».
- Рукопись: `HandwritingToTextLanding.jsx:195` — «Переведите рукописный текст с фото в печатный»; CTA `:202-209` «Загрузить фото».
- Несколько фото: `FeatureLanding.jsx:28` — «Несколько фото страниц — в текст за одну загрузку»; `:159` (в PhotoToTextLanding) «Нужно обработать несколько фото?».
- Таблица: `FeatureLanding.jsx:28` — «Таблица с фото — в строки и столбцы»; CTA `:30` «Загрузить фото таблицы».

## 6. Библиотеки интерфейса (client\package.json:13-29)

- Зависимости: `axios ^1.13.2`, `react ^19.2.0`, `react-dom ^19.2.0`, `react-router-dom ^7.12.0` (`package.json:14-17`).
- Dev: `vite ^7.2.2`, `@vitejs/plugin-react ^5.1.0`, `eslint ^9.39.1` и плагины, `globals`, типы React (`package.json:19-28`).
- UI-кита (MUI, Ant Design, Chakra и т.п.): не найдено.
- CSS-фреймворка (Tailwind, Bootstrap и т.п.): не найдено; стили — собственный `index.css`.
- Иконок-библиотеки (lucide, react-icons, FontAwesome и т.п.): не найдено; иконки — инлайн SVG (например `UploadIcon` в `HandwritingToTextLanding.jsx:208`).
- Библиотек анимаций (framer-motion, GSAP и т.п.): не найдено.

## Не найдено
- Файлов с дизайн-токенами вне `index.css` (например `tokens.css`, `theme.js`): не найдено.
- Хедер главной с логотипом и навигацией отдельно не выписывался (`AppHeader.jsx` не читался).
- Содержимое страниц `AboutPage`, `PackagesPage`, `AccountPage` не читалось (вне объёма).
