# Сопровождаемость кода word2you.ru: что вынести и объединить

Кому: Ольге (для решения) и её ИИ-агенту (для исполнения). От: аналитик (Sonnet), только чтение.
Репозиторий: `OlgaIL/myworld`, коммит `f584c5b`. Пути ниже — от корня репозитория. Тесты, сборку и npm не запускал. Оценки помечены «оценка».
Проверка по лимиту: 30+ вызовов инструментов, глубокого чтения мало, поэтому «доли совпадения» — оценки по структуре, не построчное сравнение.

## Резюме для решения

Код в целом здоровый: слои routes -> services -> repositories есть, проверка прав вынесена в middleware, запросы клиента собраны в `client/src/services/*`, мёртвого кода почти нет (3 файла из 242). Главные неудобства:
1. Три гигантских файла (AdminPage 1125 строк, guestRoutes 865, photoRoutes 699) — в них агент теряется и ломает соседнее.
2. Цены пакетов продублированы вручную на клиенте и сервере (риск «на сайте одна цена, списывается другая»).
3. Шапка посадочных страниц скопирована 3 раза; даты форматируются 9 разными функциями; склонение «страниц/обработок» написано 3 раза.
4. Нет Prettier, нет CI, нет pre-commit; ESLint только на клиенте; часть файлов сжата в «простыню» (FeatureLanding.jsx, documentsApi.js) — агенту трудно делать точечные правки.
5. 71 файл в docs/ без карты «с чего начать»; AGENTS.md (9 строк) про процесс, а не про устройство кода.

Рекомендую начать с шагов 1–5 из списка в конце: дёшево и почти без риска.

## 1. Карта размеров

Топ-20 клиент (`client/src`, строк): AdminPage.jsx 1125; DocumentTextVariants.jsx 617; App.jsx 573; HandwritingToTextLanding.jsx 473; useCabinetFilters.js 381; api.js 360; AccountPage.jsx 345; DocumentPage.jsx 340; AdminImprovementRequests.jsx 338; TermsPage.jsx 324; PhotoCard.jsx 301; PrivacyPage.jsx 292; prepareImageForUpload.js 276; analytics.js 271; AboutPage.jsx 270; Gallery.jsx 250; usePhotos.js 248; mergeFormattedTables(.test).js 237/234; MultipagePreview.jsx 234.

Топ-20 сервер (без tests/db, строк): routes/guestRoutes.js 865; routes/photoRoutes.js 699; routes/adminRoutes.js 682; services/aiService.js 581; services/documentTableService.js 527; repositories/usersRepository.js 499; routes/authRoutes.js 337; repositories/photosRepository.js 337; guestDocumentsRepository.js 335; utils/tableImageGrid.js 324; services/prompts/openaiPrompt.js 312; paymentsRepository.js 288; documentService.js 256; utils/textCorrections.js 242; routes/paymentRoutes.js 237; improvementRequestsRepository.js 235; documentUploadService.js 234; processingPipelineService.js 222; timewebAiService.js 220; emailAuthService.js 219.

Подсчёт `useState(` / `useEffect(` — по grep, функции — по grep (оценка).

### Клиент, три самых больших
- `client/src/pages/AdminPage.jsx` (1125): 46 useState, 11 useEffect, ~43 функции. Внутри 4 компонента: `AdminLogin` (178), `AdminUserDetails` (236–553, ~320 строк), `AdminDashboard` (554–1093, ~540 строк), `AdminPage` (1094) плюс ~10 мелких форматтеров (строки 39–152: даты, подписи источника, устройства, Метрики). Швы: (а) форматтеры -> `utils/adminFormat.js`; (б) `AdminLogin` -> свой файл; (в) `AdminUserDetails` -> `components/AdminUserDetails.jsx` (рядом уже есть AdminUserDrawer, AdminUsersTable — папка уже так устроена); (г) `AdminDashboard` -> разрезать по вкладкам/секциям и вынести 46 состояний в 2–3 хука (`useAdminUsers`, `useAdminFilters`). Админку видит только владелец, поэтому режется спокойно.
- `client/src/components/DocumentTextVariants.jsx` (617): 9 useState, 5 useEffect, ~14 функций; смесь переключения вариантов текста, копирования, таблиц. Строка 376 — плотный код вида `variants.some(v=>v.id==="fo...` (стиль без пробелов). Шов: чистая логика (выбор варианта, слияние таблиц) уже частично в `utils/formattedText.js`, `mergeFormattedTables.js` — вынести остаток туда и покрыть тестом; вкладки и панель копирования — отдельные компоненты.
- `client/src/pages/App.jsx` (573): 10 useState, 5 useEffect; это и корневой компонент, и маршруты, и логика кабинета, и модалка (`<Modal` из App). Шов: маршруты -> `routes.jsx`; логика входа/кабинета -> хуки (часть уже в `hooks/`, например `useCabinetUpload.js` — но он нигде не используется, см. п. 7).

### Сервер, три самых больших
- `server/routes/guestRoutes.js` (865): 21 функция/роут, 10 catch. В роутах 11 вспомогательных функций (cookie гостя, разбор IP/User-Agent, `prepareGuestUpload`, `enrichGuestDocumentWithAi`, `buildGuestStateForSession`) — это бизнес-логика, ей место в `services/`. Роутов всего 5, значит почти 700 строк — не роуты, а логика. Швы: cookie/сессия гостя -> `services/guestSessionService`; загрузка и AI-обогащение -> `guestUploadService`; ответы/маппинг -> `utils/guest.js` (уже есть).
- `server/routes/photoRoutes.js` (699): 12 роутов, 17 мест с SQL/транзакцией прямо в роуте. `POST /api/photos/:id/tables` (238–343, ~100 строк) сам берёт соединение из пула, ставит advisory-локи (252–337), открывает BEGIN/COMMIT — это должно быть в `documentTableService`/репозитории. Строка 397: прямой `select ... recognition_improvement_requests` в роуте — должен быть в `improvementRequestsRepository`.
- `server/routes/adminRoutes.js` (682): 36 функций. Смешаны логин админа (386–410), `requireAdmin` (98), мапперы данных `mapAdminUser/AccessRequest/ProcessingCreditEvent/ImprovementRequest` (146–300), настройки (314) и ~28 эндпоинтов. Швы: мапперы -> `utils/adminMappers.js` (чистые функции, тестируются легко); логин/сессия -> `adminAuthRoutes.js`; уже есть `adminUsersRoutes.js` и `ocrReviewRoutes.js` — дальше идти тем же путём.

## 2. Дублирование на клиенте

Страницы-близнецы (оценка по структуре, не построчно):
- `PhotoToTextLanding.jsx` (233) и `HandwritingToTextLanding.jsx` (473): одинаковый каркас `<main className="landing-page">` -> `landing-header` -> `landing-hero` -> `landing-section#how` -> `landing-split#cases` -> `landing-split#batch` -> финал + `PageFooter`. Тексты и данные разные, разметка секций совпадает, оценка 60–70% по структуре. Одинаковые блоки с id `#how`, `#cases`, `#batch` встречаются в обеих.
- `FeatureLanding.jsx` (47 строк, но строки по несколько сотен символов): две страницы (batch/таблица) в одном файле через `batch ? ... : ...` в каждой строке. Работает, но править тексты и разметку агенту опасно — условие стоит в десятках мест. Лучше два набора данных (объект `content.batch`/`content.table`) и один каркас.
- Шапка `landing-header` скопирована 3 раза: `FeatureLanding.jsx:12` (экспорт `FeatureHeader`, используется только там), `PhotoToTextLanding.jsx:52`, `HandwritingToTextLanding.jsx:167`. Меню в них отличается, значит при добавлении страницы надо править 3 места. Кандидат: общий `LandingHeader` (меню — один массив ссылок, один раз).
- Юридические страницы `TermsPage` (324), `PrivacyPage` (292), `AboutPage` (270): текст; общий каркас «заголовок + разделы + подвал» — кандидат на `LegalPageLayout` (польза малая, т.к. это в основном контент).

Повторяющиеся блоки и логика:
- Форматирование дат: 9 разных функций — `AdminAccessRequests.jsx:3,15`, `AdminImprovementRequests.jsx:23`, `AdminProcessingCredits.jsx:1`, `AccountPage.jsx:12`, `AppHeader.jsx:8`, `DocumentPage.jsx:43`, `GuestDocumentCard.jsx:15`, `PhotoCard.jsx:25`, `AdminPage.jsx:39,104,117`, `useCabinetFilters.js:79,84`. В `client/src` 18 вхождений `toLocaleString/DateString/Intl`. Кандидат: `utils/formatDate.js` (`formatDate`, `formatDateTime`, `formatCreatedAt`). Выгода средняя, риск малый (чистые функции).
- Склонения: `utils/publicLimits.js:6` (`processingCountText`), `MultipageDocument.jsx:18` (`pageCount`), `previews/MultipagePreview.jsx:43` (тот же `pageCount`), `PhotoCard.jsx:230` — третий вариант. Кандидат: `utils/plural.js` `plural(n, [one, few, many])`. Малая/средняя польза, риск малый.
- Модальные окна: компонент `components/Modal.jsx` есть, но используется только в `App.jsx`, `OcrReviewPage.jsx`, `MultipagePreview.jsx`. 5 диалогов делают свой `role="dialog"/aria-modal` сами: `ArchiveDeleteDialog`, `DocumentActionDialog`, `EmailAuthModal`, `ImprovementRequestModal`, `LegalAgreementModal`. Это возможный дубль фокус-ловушки, Esc, оверлея (я их не сравнивал построчно — допущение). Кандидат: перевести их на `Modal`. Польза средняя, риск средний (доступность, закрытие по Esc).
- Обработка ошибок: `EmailAuthModal.jsx:5 getErrorMessage`, `documentsApi.js:23 documentErrorMessage`, `archiveDeletion.js:20 deletionErrorMessage`, `utils/paymentError.js` — четыре отдельных «код ошибки -> русский текст». Кандидат: один справочник `constants/errorMessages.js` (общий для кодов вроде `UNAUTHORIZED`, `*_FAILED`). Польза средняя.
- fetch-запросы: хорошо — вся сеть в `services/api.js` (360), `adminApi.js`, `documentsApi.js` (axios, `withCredentials` задан один раз, `api.js:5`). Прямые axios/fetch вне services только в `PresenceTracker.jsx` и `utils/uploadDiagnostics.js`. Но каждая функция пишет `axios.get(\`${API_URL}/api/...\`).then(r=>r.data)` заново — в `documentsApi.js:5-6` уже есть удобные `read/write`; их стоит перенести в общий модуль и использовать в `api.js` и `adminApi.js` (польза малая, риск малый).
- localStorage/sessionStorage: 36 вхождений в 8 файлах (`useAuth.js`, `useDocumentUpload.js`, `useArchiveDeletion.js`, `useLegalAgreement.js`, `DocumentPage.jsx`, `CookieNotice.jsx`, `App.jsx`, `analytics.js`, `inspectlet.js`). Кандидат: `utils/storage.js` с безопасными `getItem/setItem` (try/catch на режим «приватного окна»). Польза средняя, риск малый.
- Проверка авторизации: `contexts/AuthContext.jsx` и `hooks/useAuth.js` — два места про одно и то же; не проверял, кто кого использует (допущение: можно слить; проверить перед работой). `ProtectedRoute.jsx` нигде не подключён (см. п. 7).
- Копирование в буфер (`navigator.clipboard`): `AdminUsersTable`, `AdminPage`, `OcrReviewPage` — отдельно, хотя есть `hooks/useCopyFeedback.js` и `utils/formattedClipboard.js`. Кандидат: везде `useCopyFeedback`.
- Тарифные карточки: данные в `config/paymentPackages.js`, показ в `PackagesPage.jsx` (201) и `ProcessingPackageOffer.jsx` — вероятная повторная разметка; детально не проверял.

## 3. Дублирование и слои на сервере

Хорошее: `middleware/requireAuthenticatedUser.js` (401 в одном месте) используется во всех роутах `photoRoutes`; `requireAdmin` один (`adminRoutes.js:98`); `withAccountOperation` обёртка от гонок.
Плохое:
- try/catch с одинаковым ответом: 25 вхождений `res.status(500).json({ error: "..._FAILED" })` в routes, форма почти везде одна (`photoRoutes.js:83,149,164,198,213,228,369`). Строка `error.status ? error.code : "PHOTO_DELETE_FAILED"` повторена (`photoRoutes.js:173,188` — 2 раза). Общего `asyncHandler`/`sendError` нет (поиск по `function sendError|handleError|asyncHandler` — пусто). Кандидат: `utils/routeErrors.js` с `respondError(res, error, fallbackCode)` и обёрткой `handle(fallbackCode, fn)`. Польза средняя, риск малый если по одному роуту за раз; страховка — тесты роутов (`improvementRequestRoutes`, `ocrReviewRoutes`, `documentTableRoute`, `presenceRoutes`, `clientDiagnosticsRoutes`).
- Разбор параметров: самописных `parseId/toInt/clamp` нет; `Number(x || 0)` встречается в адм. мапперах десятками (`adminRoutes.js:154-178`). Кандидат: хелпер `toCount(value)`. Польза малая.
- SQL мимо репозиториев: прямой `db`/`query` импортирован в 1 route (`photoRoutes.js`, 17 мест) и в 16 services (`accountDeletionService`, `accountDeletionCleanupService`, `accountOperationLocks`, `documentDeletionService`, `documentService`, `documentUploadService`, `emailAuthService`, `guestClaimService`, `guestCleanupService`, `guestFileIntentService`, `guestStatisticsService`, `guestStorage*`, `photoDeletionService`, `telegramNotificationsService`). Часть из них — транзакции и advisory-локи (там пул объективно нужен), так что это не обязательно ошибка; решения в docs/ про это не нашёл (AGENTS.md про слои молчит). Вывод: слой соблюдается в роутах на ~90% (кроме photoRoutes), в services — частично.
- Бизнес-логика в роутах: guestRoutes (вспомогательные 11 функций, ~400 строк) и photoRoutes (таблицы, коррекции, retry). См. п. 1.
- Одинаковые хелперы: `photoRoutes.js:69,261,419` — один и тот же расчёт баланса `processing_quota/used + gift_*` в трёх местах (строки 261–262 — вручную, 419 — через `getUserProductAccess`). Кандидат: везде `getUserProductAccess`. Малый риск при наличии `processingAccess.test.js`.

## 4. Общий код клиент-сервер

Сейчас в `shared/`: `documentLimits.mjs` (3 строки: `DOCUMENT_PAGE_LIMIT`, `DOCUMENT_UPLOAD_BATCH_LIMIT`) и `formattedVariantRules.mjs` (33). Импортируют: `server/config/documentLimits.js`, `server/utils/guest.js`, клиент (`documentsApi.js`, `useDocumentUpload.js`, `ArchiveMergeDialog.jsx`, `formattedVariantVisibility.js`, `mergeFormattedTables.js`). Это правильный пример, его и надо расширять.
Продублировано вручную:
- Пакеты оплаты: `client/src/config/paymentPackages.js` (id start/mini/standard/maxi, price 99/290/590/1490) и `server/config/paymentPackages.js` (то же + `amount` 20/50/150/500). Расходятся поля и тексты (клиент: `value: "20 обработок"`, `action: "Оплатить 99 ₽"`; сервер: `amount: 20`). Если поменять цену в одном месте — сервер и сайт разойдутся. Тест `server/tests/paymentPackages.test.js` есть, но сверки с клиентом не видно (допущение). Кандидат: `shared/paymentPackages.mjs` (id, title, amount, price, oneTime) + клиентская надстройка с текстами. Польза большая (деньги), трудоёмкость малая, риск малый-средний.
- Статусы документов: клиент `constants/documentStatuses.js` (метки), на сервере строки `"processed"` и пр. разбросаны (24 вхождения `'processed'` в серверном коде). Кандидат: `shared/documentStatuses.mjs`.
- Тексты ошибок AI: `AI_UNAVAILABLE_MESSAGE` на клиенте (`constants/documentStatuses.js:1`), схожие тексты есть в серверном `docs/PROCESSING_FAILURE_MESSAGES.md` и коде — стоит свести (допущение; сервер не просматривал построчно).
- Склонения и коды ошибок — см. п. 2.

## 5. Структура папок client/src

По типу, не по фичам: `components` (~70 файлов в одном уровне, включая css), `pages`, `hooks` (16), `utils` (35 файлов), `services` (5), `constants`, `config`, `contexts`, `previews`. «Свалка» умеренная: components на ~70 файлов плоско и перемешаны Admin*, Guest*, Document*, Cabinet*, Archive*, Batch* — по префиксам имён уже видны фичи. Кандидат: подпапки `components/admin`, `components/guest`, `components/document`, `components/cabinet`. Это переименование путей — механическое, но обязательно трогает импорты (риск: опечатка в пути, ловится сборкой/lint). Польза средняя для агента (меньше ощущения свалки). Отдельные `config/` и `constants/` — две папки на одну идею. Единообразие имён: компоненты PascalCase.jsx — ок; CSS лежит и в `components/*.css`, и в `pages/*.css`, часть CSS вообще не рядом (компонентов без css больше); `FormattedList.js` — компонент с расширением .js (`components/FormattedList.js`). Больших utils-свалок нет (самый большой `prepareImageForUpload.js` 276 — одна тема).

## 6. Конфиг и константы

- `process.env` на сервере вне `config/`: 25 вхождений в 12 файлах; внутри `config/` — 87. Нарушители: `db/index.js` (3), `services/statementHeadingPreviewService.js` (3), `requisiteProcessingService.js` (3), `utils/tableFailurePolicy.js`, `utils/photos.js`, `services/ocrReviewService.js`, `ocrLayoutService.js`, `localGuestCleanupWorker.js`, `guestStatisticsService.js`, `routes/guestRoutes.js`, `routes/presenceRoutes.js`. Это немного: конфиг в основном в одном месте (`server/config/env.js`, `private-env.js`, `timeweb.js`, `documentTables.js`, `tableLimits.js`, `processingLimits.js`). Кандидат: перенести 12 чтений в `config/`. Польза малая/средняя, риск малый.
- На клиенте process.env нет (Vite — `import.meta.env`; не считал).
- Магические числа: константы `DOCUMENT_DELETE_BATCH_LIMIT = 100`, `DOCUMENT_DELETE_PAGE_LIMIT = 500` лежат в `server/config/documentLimits.js:3-4`, но клиент их не знает (допущение: проверка только на сервере — это нормально). Магические числа вроде `763654`, `763655` (ключи advisory-локов) — прямо в `photoRoutes.js:333,337` и, вероятно, в `accountOperationLocks.js`: кандидат — именованные константы в одном файле, чтобы два ключа не совпали.

## 7. Инструменты качества, тесты, мёртвый код

- ESLint: только клиент (`client/eslint.config.js`, правила recommended + react-hooks + react-refresh, `no-unused-vars` как error), скрипт `npm run lint`. На сервере ESLint нет (`server/eslint.config.js` отсутствует). Prettier, TypeScript, `jsconfig.json`, husky/pre-commit — нет. `.github/workflows` — нет, CI нет. Мононерепо без общего скрипта «проверить всё»: корневой `package.json` — только `dev`.
- Скрипты тестов: клиент `node --test` (`client/package.json`), сервер — набор отдельных скриптов `test:timeweb`, `test:admin-users`, `test:email-auth`, `test:seo`, `test:ocr-review`, `test:improvement-requests`, `test:upload-diagnostics`, `test:documents` и т.д. (`server/package.json`); общего `npm test` на сервере я не увидел — часть из 74 файлов может не входить ни в какой скрипт (допущение, проверить). Для агента это значит: «запусти все тесты» не работает одной командой.
- Покрытие по именам: сервер 74 тест-файла, хорошо покрыты таблицы/OCR/Timeweb/гости/платёжные пакеты/дубли. Нет тестов (по имени): `authRoutes`, `paymentRoutes`, `photoRoutes`/`guestRoutes` как целые (есть точечные `guestUploadDiagnostics`, `guestFormattedVisibility`, `photoDeletion`), `usersRepository`, `photosRepository`, `paymentsRepository`, `aiService`, `processingPipelineService` (частично через `timewebPipeline.test.js`). Клиент: 33 тест-файла в `client/tests` + `.test.js` рядом с utils (6); компоненты почти не тестируются рендером (в имени есть `documentPageRefactor`, `guestExperienceRefactor` — это, похоже, проверки структуры); AdminPage, App, DocumentTextVariants, PhotoCard отдельных тестов не имеют по имени. Значит резать AdminPage/guestRoutes безопасно только после «страховочного» теста или маленькими механическими шагами.
- Мёртвый код (по скрипту: файл нигде не импортируется по имени; проверено 242 файлов клиента и сервера без tests/db/scripts): всего 3 файла: `client/src/components/AccessLimitMessage.jsx`, `client/src/components/ProtectedRoute.jsx`, `client/src/hooks/useCabinetUpload.js`. Совпадает ли с динамическими импортами — не проверял (допущение, перед удалением grep по имени). Дополнительно: `FeatureHeader` (экспорт) использован только в своём файле.
- Папки `work/` (`work/batch-promo-2026-11-07`) и `marketing/` (`reference`, `reports`) лежат в корне продукта — это не код сайта; решения о них в AGENTS.md нет. Кандидат: вынести из репозитория продукта или поставить в `.gitignore`.
- Стиль: Prettier нет, форматирование неоднородное: `documentsApi.js` и `FeatureLanding.jsx` написаны в сжатом виде, `DocumentTextVariants.jsx:376` — без пробелов. Агенту такие строки править тяжелее, а diff — нечитаем.

## 8. Документы

`docs/`: 71 файл. По названиям: `DEPLOY_*` — 17 файлов (по одному на выкладку, с датами), `RELEASE_*` — 11, `*_TASK.md` — 5 (`ADMIN_ACCOUNT_DELETION_TASK`, `ADMIN_GUEST_CLEANUP_TASK`, `ADMIN_USERS_TASK`, `GUEST_STORAGE_TASK`, `MULTIPAGE_DOCUMENTS_TASK`, `TIMEWEB_MANUAL_PROVIDER_TASK`), `*_REPORT`, `*_LOCAL_2026_*`, `*_PLAN_*`, `*_REVIEW_*`. Итого ~40 файлов — разовые записи по выкладкам, они устарели после выкладки, но поиск по docs/ их находит и конкурирует с актуальными (`MONITORING.md`, `BACKUP_RESTORE.md`, `ENV_PROCESSING_GUIDE.md`, `GUEST_STORAGE.md`). Отдельный `docs/ROADMAP.md` — 1129 строк; AGENTS.md требует его вести, но такой объём агенту дорого читать целиком. Карты «с чего начать» нет: нет README/ARCHITECTURE; есть только `AGENTS.md` (9 строк, 896 символов, правила процесса: работать в одной папке, не деплоить, вести ROADMAP). Кандидат: `docs/README.md` (карта: какие документы живые, где слои кода, как запускать тесты, где правила) и папка `docs/archive/` для DEPLOY_/RELEASE_/TASK_ с датами. Это решение владельца (Ольги), не моё.

## Кандидаты, от лучшего «польза/риск» к худшему

| # | Что | Из каких файлов | Польза | Труд | Риск | Страховка |
|---|---|---|---|---|---|---|
| 1 | Карта для агента: `docs/README.md` + расширить AGENTS.md (слои, где что, как тестировать, «большие файлы режем малыми шагами») | docs/, AGENTS.md | большая | 1–2 ч | нулевой | нет нужна |
| 2 | Архив разовых документов: DEPLOY_*, RELEASE_*, *_TASK -> `docs/archive/` | docs/ | средняя | 1 ч | нулевой | git |
| 3 | `shared/paymentPackages.mjs` вместо двух копий цен | `client/src/config/paymentPackages.js`, `server/config/paymentPackages.js` | большая | 2–3 ч | малый-средний | `server/tests/paymentPackages.test.js` + добавить сверку клиента |
| 4 | Один `utils/formatDate.js` + `utils/plural.js` | 9 файлов с форматтерами (п. 2), 3 файла со склонениями | средняя | 2–3 ч | малый | написать тест на функции (есть образец `publicLimits.test.js`) |
| 5 | Удалить 3 неиспользуемых файла (после grep) | `AccessLimitMessage.jsx`, `ProtectedRoute.jsx`, `useCabinetUpload.js` | малая | 15 мин | малый | `npm run lint` + сборка у владельца |
| 6 | Общий `LandingHeader` + массив ссылок меню | `FeatureLanding.jsx:12`, `PhotoToTextLanding.jsx:52`, `HandwritingToTextLanding.jsx:167` | средняя | 1–2 ч | малый | `tests/handwritingLanding.test.js` (проверить, что не ломает) |
| 7 | Prettier + общий скрипт «проверить всё» (lint + все тесты) + ESLint на сервер; CI позже | корень, client/, server/ | большая | 2–4 ч | средний (шум в diff при первом форматировании — делать одним отдельным коммитом) | git |
| 8 | Вынести мапперы и логин админа из `adminRoutes.js` | `server/routes/adminRoutes.js:146-300, 386-410` | средняя | 2–3 ч | малый (чистые функции) | `adminUsersDirectory`, `adminMonitoring`, `adminProcessingSettings`, `giftProcessing` тесты |
| 9 | `respondError`/обёртка для 25 одинаковых `status(500)` | `server/routes/*.js` | средняя | 3–4 ч по роуту за шаг | малый | тесты роутов (есть для improvementRequest, ocrReview, documentTable, presence, clientDiagnostics) |
| 10 | Разрезать `AdminPage.jsx`: форматтеры, `AdminLogin`, `AdminUserDetails` в отдельные файлы (без изменения логики) | `client/src/pages/AdminPage.jsx` | большая | 3–5 ч | малый, если только «переезд» | `client/tests/adminUsers.test.js`, lint; ручная проверка у владельца |
| 11 | Вынести логику гостя из `guestRoutes.js` в `services/guest*` | `server/routes/guestRoutes.js:46-310` | большая | 5–8 ч | средний | `guestStorage`, `guestUploadDiagnostics`, `guestFormattedVisibility`, `guestDocumentImprovementStatus` |
| 12 | Убрать SQL/транзакцию из `photoRoutes.js` (таблицы, строка 397) | `photoRoutes.js:238-343, 397` | средняя | 4–6 ч | средний-высокий (локи) | `documentTableRoute.test.js`, `documentTableService.test.js`, `photoDeletion.test.js` |
| 13 | Один `utils/storage.js` для localStorage; `process.env` (12 мест) -> `config/` | 8 клиентских файлов; 12 серверных | малая-средняя | 2–3 ч | малый | lint |
| 14 | Перевести 5 диалогов на `Modal.jsx` | `ArchiveDeleteDialog`, `DocumentActionDialog`, `EmailAuthModal`, `ImprovementRequestModal`, `LegalAgreementModal` | средняя | 4–6 ч | средний (Esc, фокус, мобильная вёрстка — CSS не моя зона) | тестов на диалоги нет — ручная проверка |
| 15 | Подпапки в `components/` (admin, guest, document, cabinet) | components/ (~70 файлов) | средняя | 2–3 ч (механически) | средний (много импортов) | сборка + lint |
| 16 | Разрезать `FeatureLanding.jsx` на два набора данных | `pages/FeatureLanding.jsx` | малая | 1–2 ч | малый | `handwritingLanding.test.js`-подобный тест |
| 17 | Разрезать `DocumentTextVariants.jsx` / `App.jsx` | см. п. 1 | средняя | 4–6 ч | средний | `formattedText.test.js`, `formattedVariantVisibility.test.js`; для App тестов нет |
| 18 | Убрать `work/`, `marketing/` из репозитория продукта | корень | малая | 15 мин | малый | git |

## Что не нашлось / не проверено
- Не сравнивал построчно близнецов (доли — оценки), не открывал `Gallery`, `PackagesPage`, `AuthContext` vs `useAuth`.
- Не проверял, входят ли все 74 серверных теста в какие-либо скрипты `package.json`.
- Не обнаружил в docs/AGENTS.md решений «так и задумано» про прямой SQL в services или про сжатый стиль кода; если они есть в ROADMAP.md (1129 строк) — я его не читал.
- Стили (CSS/БЭМ) и скорость не трогал по заданию.
