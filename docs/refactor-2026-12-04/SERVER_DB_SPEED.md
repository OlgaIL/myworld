# Скорость сервера и базы word2you.ru — разбор (только чтение кода)

Кому: Ольга (резюме) и её ИИ-исполнитель (части 2–6). От: аналитик кода (Sonnet). Дата: 2026-12-04.
Репозиторий: `OlgaIL/myworld`, коммит `f584c5b`. Пути ниже — от корня репозитория. Код не менялся, тесты и сервер не запускались.
Сети не было: что делает nginx на боевом сервере, из кода не видно (его конфиг лежит вне репозитория).

## 1. Резюме для решения

1. Самое тяжёлое место — не «медленный код», а устройство: распознавание документа идёт прямо внутри одного HTTP-запроса (ждёт сам браузер), без очереди и без лимита одновременных обработок. Ожидание — это время OCR плюс GPT (таймаут GPT 20 с, OCR 30 с / 10 с). Автор осознанно не хочет автоповтор и параллельную загрузку — этого не трогаем.
2. На каждый запрос залогиненного пользователя сервер делает запрос в базу `select * from users` (даже на картинки, страницы и пинг присутствия). Это самый частый и самый дешёвый для исправления источник нагрузки.
3. Список архива (`/api/documents`) каждый раз отдаёт ВСЕ документы со ВСЕМИ страницами и ПОЛНЫМ текстом (ocr_text, clean_text) без пагинации на сервере. Это решение автора (docs/MULTIPAGE_DOCUMENTS_DESIGN.md:35), но при росте архива это главный кандидат на медленный ответ и тяжёлый запрос.
4. Публичные страницы: `fs.readFileSync` читает HTML с диска на каждый заход (server/app.js:186). Сжатия ответов в коде нет (compression не подключён), заголовков кеша для статики кроме значений express по умолчанию нет. Нужно проверить, не делает ли это nginx.
5. Сессии лежат в памяти процесса (MemoryStore по умолчанию), это не про скорость, а про риск: при перезапуске pm2 все разлогиниваются, а запустить несколько процессов (cluster) нельзя без смены хранилища.
6. Замеров скорости почти нет: есть только логи шагов загрузки/распознавания. Ни времени обычных запросов, ни медленных SQL. С этого и начать (раздел 8).

## 2. Каркас (пункт 1 задания)

- Фреймворк: Express 5 (server/package.json: `"express": "^5.1.0"`), ESM, `node server.js` (server/server.js:58, порт 4000 зашит).
- Запуск: один процесс под pm2 (`pm2 restart myworld-server`, docs/DEPLOY_TIMEWEB_MANUAL.md:187). Режимов cluster/instances в docs и scripts нет (grep). Перед ним nginx (docs/NGINX_UPLOAD_DIAGNOSTICS.md) — его конфиг не в репозитории.
- Порядок middleware, всё на КАЖДЫЙ запрос (server/app.js:97-109):
  1. `observeUploads` (серверная подсказка Telegram о загрузках, только если задан токен) — app.js:97, services/uploadAlertsService.js.
  2. `cors` — app.js:98.
  3. `express.json()` — app.js:99, лимит по умолчанию 100 КБ (параметры не заданы; факт: код `express.json()` без аргументов).
  4. `express-session` с памятью процесса: `session({ secret, resave:false, saveUninitialized:false })` — app.js:100. Параметра `store` нет, значит MemoryStore.
  5. `passport.initialize()` и `passport.session()` — app.js:101-102. Здесь на каждый запрос с сессией срабатывает `deserializeUser` → `findUserById` → `select * from users where id=$1` (server/auth/passport.js:162-169, server/repositories/usersRepository.js:162-165).
  6. `normalizePageUrl` (разбор URL), заголовок `X-Robots-Tag` для служебных путей — app.js:103-109.
- Сжатия ответов нет: в server/package.json нет пакета compression, в app.js нет gzip (grep по server и docs: нет настроек сжатия в коде). Если не включено в nginx — JSON архива (см. п. 6.1) и HTML уходят несжатыми. ПРОВЕРИТЬ nginx.
- Статика: `app.use(express.static(clientDistDirectory, { index:false }))` — app.js:177, без maxAge/immutable: express по умолчанию даёт `Cache-Control: public, max-age=0` и ETag. Хешированные файлы Vite (assets/*.js) при этом перепроверяются при каждом заходе (условный запрос 304), а не берутся из кеша браузера. Нужно сверить с nginx. Эту часть детальнее разбирает «браузерный» агент.
- HTML-страницы: app.js:179-196, `fs.readFileSync(...)` + `injectSeoHead(...)` на каждый запрос публичной/приватной страницы (без кеша в памяти). `buildRobotsTxt`/`buildSitemapXml` — собираются на каждый запрос (server/seo.js:72), но это лёгкая строка из массива.
- Заголовки кеша API: у `/api/documents*` стоит `private, no-store` (routes/documentRoutes.js:11-14), у `/api/public-limits` — `no-store` (app.js:120). Картинки: `res.sendFile` (routes/photoRoutes.js:161, 210) — express ставит ETag и `max-age=0`, то есть браузер каждый раз спрашивает «не изменилось?», но не качает заново; документ не меняется — можно было бы `private, max-age`.

## 3. Сессии и авторизация (пункт 2)

- Хранение: в памяти процесса (MemoryStore по умолчанию, app.js:100). Redis/PostgreSQL не используются. Минусы: не масштабируется на несколько процессов; сессии пропадают при перезапуске/деплое; MemoryStore в продакшене у express-session не рекомендуется (предупреждение в консоли).
- Запросов в базу до обработчика для залогиненного: 1 (`select * from users where id=$1`, поле берётся целой строкой). Для гостя: сессия express пуста (saveUninitialized:false), гостевая сессия ищется отдельно по cookie внутри роутов guestRoutes.
- Дополнительно на «тяжёлых» маршрутах `withAccountOperation` (routes: загрузка `/api/upload`, `/api/photos/:id/process`, таблицы, все изменяющие `/api/documents/*`, `/api/document-uploads/*`): ещё +1 клиент из ОТДЕЛЬНОГО пула блокировок (`new pg.Pool({... max:20})`, server/services/accountOperationLocks.js:10) с advisory-lock, +1 запрос `select id from users where id=$1` (там же, строка 38), а `/api/photos/:id/process` ещё раз `findUserById` (routes/photoRoutes.js:377). Итого для распознавания: 3 чтения users + захват lock-соединения на всё время распознавания.
- Пинг присутствия `POST /api/presence` (routes/presenceRoutes.js, клиент: client/src/components/PresenceTracker.jsx:14) сам по себе не ходит в базу, но для залогиненного проходит через deserializeUser — то есть каждый пинг = 1 запрос в базу. Частоту пинга в клиенте не проверял.

## 4. Загрузка и распознавание документа (пункт 3)

Путь личного кабинета: клиент → `POST /api/upload` (routes/photoRoutes.js:87) → `POST /api/photos/:id/process` (photoRoutes.js:373). Путь гостя: `/api/guest/upload` (routes/guestRoutes.js:491), затем обработка в том же файле (~строки 700-790). Многостраничные загрузки: `PUT /api/document-uploads/:id/items/:itemId` (routes/documentUploadRoutes.js:25, multer в память, лимит 10 МБ, 1 файл).

- Синхронно или в фоне: СИНХРОННО внутри HTTP-запроса. Обработчик `process` ждёт `await processImageWithPipeline(...)` или `recognizeAndCacheOcr(...)` + ИИ-обогащение и только потом отвечает (photoRoutes.js:446, 551). Очереди и фоновых задач для распознавания нет. Фоновые воркеры есть только для удаления аккаунтов, чистки гостей и Telegram-outbox (server/server.js:52-56).
- Сколько ждёт пользователь (таймауты, факты):
  - Google OCR: 30 с, retry выключен (services/ocrService.js:35).
  - Yandex OCR: 10 с (ocrService.js:118).
  - Timeweb GPT: 20 с по умолчанию (config/timeweb.js:6, `TIMEWEB_TIMEOUT_MS`), maxRetries 0 (services/timewebAiService.js:158). Yandex AI: 20 с (config/env.js:68). Таблицы: от 30 с, при инвентаризации от 120 с (services/documentTableService.js:341), maxRetries 0.
  - Итого худший случай одного обычного запроса: OCR (до 30 с) + GPT (до 20 с) ≈ до ~50 с в штатных таймаутах (оценка: сумма таймаутов). Реальные времена — только из логов (раздел 8).
- Что блокирует event loop (блокирует ВСЕ запросы процесса, т.к. процесс один):
  - `fs.readFileSync(imagePath).toString("base64")` — чтение файла до 10 МБ и перевод в base64 в обработчике (services/aiService.js:306; Yandex OCR — services/ocrService.js:83). Сам файл читается быстро, но 10 МБ → base64 ≈ 13 МБ строка и копии — это десятки миллисекунд на каждую картинку, а в JSON-тело запроса axios сериализует ещё раз.
  - `fs.existsSync` на каждое чтение картинки (photoRoutes.js:157, 206; guestRoutes.js:360) и `unlinkSync` при ошибке (photoRoutes.js:132) — мелкие синхронные обращения к диску, на быстром диске незаметны.
  - sharp (utils/tableGridRecovery.js, tableImageGrid.js, tablePageInventory.js): `sharp` работает в пуле потоков libuv (асинхронно), но лимит `limitInputPixels: 40_000_000` разрешает обработку картинок до 40 мегапикселей; дефолтный пул libuv — 4 потока, на них же сидят DNS, fs и crypto. Затрагивает только таблицы (платная функция).
  - Большой JSON: `express.json()` лимит 100 КБ — не риск. Исходящие тела OCR/GPT с base64 — несколько МБ, но разовые.
- Где файлы: на диске сервера (multer.diskStorage, `userUploadsDir`, photoRoutes.js:40-47; для многостраничной загрузки `fs.writeFile` в диск, documentUploadService.js:153). В PostgreSQL лежат пути (`storage_path`) и результаты текста; бинарных картинок в базе НЕТ. Макет OCR (`document_ocr_layouts.artifact`, jsonb) хранится в базе — размер неизвестен, см. раздел 8.
- Ограничение одновременных обработок: общего лимита нет. Есть блокировка «одна обработка на пользователя» (advisory-lock `ACCOUNT_BUSY` 409, accountOperationLocks.js:40) и на документ (`DOCUMENT_BUSY`). То есть 20 разных пользователей одновременно = 20 одновременных OCR+GPT вызовов + 20 занятых соединений пула блокировок (max:20). 21-й запрос получит ошибку/ожидание ≤2 с (`connectionTimeoutMillis: 2000`) — это ограничитель, но случайный, не управляемый.
- Повторные попытки: в коде `maxRetries:0`/`retry:null`; повтор — ручной (кнопка). Автоповтор осознанно отвергнут автором — не предлагаю.
- Соединение пула в транзакции/блокировке во время внешнего вызова: `POST /api/photos/:id/tables` берёт клиента из основного пула (`getPool().connect()`, photoRoutes.js:248), держит его с advisory-lock и вызывает `await extractDocumentTables(current)` (photoRoutes.js:288) — до 30–120 с. Это не BEGIN-транзакция (BEGIN только на строке 307, после вызова), но соединение основного пула занято на всё время вызова ИИ. Основной пул без настройки: по умолчанию max=10 (см. 5.1). 10 одновременных таблиц = пул исчерпан, ВСЕ запросы сайта встанут в очередь на соединение. Риск реальный, вероятность зависит от количества платных пользователей с таблицами (оценка: сейчас низкая).
- Остальные транзакции: внешних HTTP-вызовов внутри `BEGIN…COMMIT` не нашёл (в документации автор прямо пишет, что сетевая работа держится вне транзакции: services/accountOperationLocks.js:5-6). Письмо с кодом входа отправляется ВНУТРИ `withTransaction`? — нет: `sendCode` вызывается после (services/emailAuthService.js:116, транзакция закрыта в 65-115). Проверено выборочно, не по всем сервисам.

## 5. База данных (пункт 4)

### 5.1 Пул
server/db/index.js:9-52. `new Pool({ connectionString, ssl })` — больше ничего. Значит: `max=10`, `idleTimeoutMillis=10000`, `connectionTimeoutMillis=0` (ждать соединение бесконечно, без ошибки), без `statement_timeout`/`query_timeout` (кроме отдельных запросов: `query_timeout:3000` в app.js:86 и publicLimitsService.js:12). Второй пул: lockPool max=20 (accountOperationLocks.js:10). Итого до 30 соединений с одного процесса. Нужно проверить `max_connections` у базы (Timeweb) и сколько их реально занято.

### 5.2 Таблицы и индексы (из 51 миграции server/db/migrations; перечень собран по `create index` и `unique`)
Всего в db/migrations 51 файл (001–051), не 55 (факт: `ls`).

| Таблица | Индексы (кроме первичного ключа) |
|---|---|
| users | google_id (unique), idx_users_access_expires_at, legal_accepted_at, metrika_client_id (частичный), yandex_id/vk_id/sber_id/mts_id (unique, частичные). НЕТ индекса по email (проверить: вход по email — `email_normalized` в запросах emailAuth/usersRepository) |
| photos | (user_id, created_at desc), (status), unique(id,user_id), unique (user_id, document_title_key(display_title)) |
| guest_sessions | unique session_token |
| guest_documents | (guest_session_id, created_at desc), (expires_at), (status), (claimed_photo_id), unique (guest_session_id, document_title_key(display_title)) |
| access_requests | (user_id, created_at desc), (status, created_at desc) |
| payments | (user_id, created_at desc), (status, created_at desc), (user_id, package_id, status), unique частичный «один start на пользователя», unique provider_payment_id, unique idempotence_key |
| processing_credit_events | unique(payment_id) частичный, (created_at desc), (user_id, created_at desc) |
| email_login_codes | (email_normalized, created_at desc), (request_ip_hash, created_at desc), (expires_at) |
| recognition_improvement_requests | unique(photo_id) частичный (активные), (user_id, created_at desc), (status, created_at asc) |
| llm_attempt_events | (started_at) |
| notification_outbox | (next_attempt_at, id) частичный, где sent_at is null |
| guest_document_claims | (photo_id), (guest_session_id) |
| guest_file_intents | (expires_at, id), (guest_session_id), (user_id) |
| guest_activity_events | (occurred_at) |
| guest_cleanup_runs | (started_at) |
| guest_file_deletions | (confirmed_at), (file_key, started_at desc) |
| gift_processing_events | (user_id, created_at desc) |
| table_processing_attempts | (started_at) |
| documents | (user_id, archive_at desc, id), unique (user_id, document_title_key(display_title)), unique(id,user_id) |
| document_pages | pk photo_id, (document_id, position), unique(document_id, position) |
| document_upload_batches | (target_document_id, lease_until) частичный state='active' |
| document_upload_items | unique photo_id, unique(batch_id, ordinal) |
| document_aliases | pk old_document_id (индекса по user_id/anchor_photo_id нет — используется редко) |
| document_operations, document_ocr_layouts, guest_storage_retirements, account_deletion_jobs/files, guest_statistics_collection | без собственных индексов (кроме PK) — по выборке не проверял, таблицы служебные |

### 5.3 Запросы без подходящего индекса (по повторяющимся шаблонам)
- `photos where filename=$1 and user_id=$2` (repositories/photosRepository.js:137-140), вызывается почти в каждом маршруте картинки/распознавания/таблиц. Подходит только индекс (user_id, created_at): база берёт все фото пользователя и фильтрует по filename. Для обычного пользователя (десятки–сотни фото) — миллисекунды, но это самый частый запрос по photos. Решение: индекс `photos (user_id, filename)`. Выигрыш: слабый–средний; трудоёмкость малая; риск: создание индекса на боевой таблице блокирует записи — делать `CREATE INDEX CONCURRENTLY` (учти: система миграций, возможно, оборачивает файл в транзакцию — проверить db/migrate.js).
- `photos where status=...` (idx_photos_status) — низкая селективность, вероятно не используется; перед удалением проверить `pg_stat_user_indexes`.
- `users` по email: запросы входа по email (services/emailAuthService.js:165-189) — индекса по email в списке миграций не нашёл; проверить в миграции 019 колонку и `EXPLAIN` (не успел прочитать 019 целиком). Выигрыш: средний только при большом числе пользователей.
- `payments where provider_payment_id` — unique есть. Админские списки: `processing_credit_events order by created_at desc` — индекс есть.
- `select count(*) from photos where user_id=$1` (photosRepository.js:125) и `count` по documents/photos в documentsRepository.js:39-41 — под индексом (user_id,…), быстро для одного пользователя.

### 5.4 SELECT * на таблицах с тяжёлыми полями
- `listPhotosByUser`: `select * from photos where user_id=$1 order by created_at desc` без LIMIT (photosRepository.js:110-120). Используется `/api/photos`, `/api/photos-metadata` (photoRoutes.js:143-200), а `photos` содержит `ocr_text`, `clean_text`, `formatted_content jsonb`, `table_content jsonb`, `corrections jsonb`. Клиент вызывает `/api/photos-metadata` (client/src/services/api.js:177-178). Выигрыш: сильный при большом архиве, если этот маршрут всё ещё используется на первом экране (проверить, вызывается ли из клиента сейчас, или заменён на `/api/documents`). Трудоёмкость: средняя (выбрать нужные колонки).
- `findUserById`: `select * from users` на КАЖДЫЙ запрос (см. п. 3). В users есть `acquisition_context jsonb` и прочие колонки; выигрыш от кеша/сужения колонок: средний; трудоёмкость малая–средняя; риск: баланс обработок должен быть свежим — после изменения баланса кеш надо сбрасывать (в коде уже есть перечитывание под блокировкой, photoRoutes.js:375-379).
- `loadDocuments` (repositories/documentsRepository.js:12-29) — `select d.*` + `jsonb_agg(to_jsonb(p) …)`, то есть ВСЕ колонки каждой страницы документа, включая полный текст. Вызывается из `listDocuments` для списка архива (services/documentService.js:67-69) и в `mapDocument` без `detail` собирает `searchPages` с полным `text` и `cleanText` каждой страницы (documentService.js:51-54). Без LIMIT и без пагинации. Это ОСОЗНАННОЕ решение автора: «Самостоятельную серверную пагинацию не добавляем» (docs/MULTIPAGE_DOCUMENTS_DESIGN.md:35; клиент режет по 30, docs/ROADMAP.md:613). Не называю ошибкой, но это главный потенциальный тормоз архива: размер ответа ≈ весь текст всех документов пользователя. Замерить размер ответа у «тяжёлых» пользователей. Улучшение (если замер покажет): сжатие ответа (gzip) — малая трудоёмкость, сильный эффект на передаче без смены логики; отдельно — отдавать в списке только сниппет/индекс поиска, это уже изменение продукта.
- Внутри `loadDocuments` для каждого документа три `exists(...)` с join (activityColumns, строки 3-9) — коррелированные подзапросы на каждую строку; при сотнях документов это сотни мелких индексных проверок. Нужен EXPLAIN ANALYZE.

### 5.5 N+1 и цикл с запросами
- Цикл `for (const item of request.items) await client.query(insert…)` при создании пачки загрузки (services/documentUploadService.js:101) — число элементов ограничено (лимит страниц), вставка в одной транзакции; слабо.
- `for … await` с запросами в удалении документов (services/documentDeletionService.js:21-30: в цикле savepoint + assertDocumentsIdle + deletePhotosForUser) и в удалении аккаунта (accountDeletionService.js:64-109), в чистке (guestCleanupService.js:20, accountDeletionCleanupService.js:29,66). Это редкие операции (удаление), в фоне или по клику. Выигрыш: слабый.
- Реального N+1 «на каждый заход» (список → запрос на элемент) в основных чтениях не нашёл: список документов собирается одним запросом с jsonb_agg.
- Админка: `adminUsersRepository` на каждую страницу пользователей считает `count(*) from photos` как коррелированный подзапрос для КАЖДОГО подходящего пользователя в CTE `filtered` (repositories/adminUsersRepository.js:75-77), даже если сортировка не по числу документов; затем ещё 9 агрегатов по photos на страницу (строки 88-97). И сводка (строки 110-117) на каждый заход считает `count(*)` по users, `photos join users`, и группировку documents ⨝ document_pages. Это админские экраны (редкие), но при росте таблиц будут секундами. Выигрыш: средний для админки, на сайт не влияет. Трудоёмкость: средняя.
- Дашборд админки `/admin-api/llm-attempts`, `/table-attempts`, `/guest-storage`, `/presence` (routes/adminRoutes.js:418-445) считают агрегаты по `llm_attempt_events`/`table_processing_attempts`/guest-таблицам за окно часов (индексы по времени есть) — выглядит нормально, не размеряно.

### 5.6 COUNT(*) / справочные запросы на каждый заход
- `GET /api/public-limits` (клиент вызывает при открытии публичных страниц: client/src/services/api.js:8) делает запрос в `information_schema.columns` КАЖДЫЙ раз и отдаёт `no-store` (server/services/publicLimitsService.js:8-13, app.js:119-122). `information_schema` в PostgreSQL — тяжёлое представление (миллисекунды–десятки миллисекунд). Кеш на 5–10 минут в памяти — выигрыш: средний (самый частый публичный запрос), трудоёмкость малая, риск малый (значение меняется только миграцией; сброс кеша при рестарте). ПРОВЕРИТЬ, на каких страницах клиент вызывает этот запрос (на каждой?).
- `/api/monitor/health` — уже кеширует результат на 10 с (app.js:147-162): хороший пример, как делать.
- `/api/health` (app.js:124-145) собирает конфигурации — без базы, дёшево.

## 6. Внешние вызовы и кеш (пункт 5)

| Вызов | Таймаут | Как выполняется | Файл |
|---|---|---|---|
| Google OCR | 30 с, retry нет | await внутри запроса пользователя | services/ocrService.js:35 |
| Yandex OCR | 10 с | await внутри запроса | ocrService.js:118 |
| Timeweb GPT | 20 с (настр.), maxRetries 0 | await внутри запроса | config/timeweb.js:6, timewebAiService.js:153-158 |
| Yandex GPT | 20 с | await внутри запроса | config/env.js:68 |
| Таблицы (GPT) | 30–120 с | await, держит соединение пула | documentTableService.js:341, photoRoutes.js:288 |
| ЮKassa | 15 с | await внутри запроса (создание/проверка платежа) | services/yookassaService.js:43, 53 |
| Яндекс.Метрика | 5 с | не проверил, вызывается ли в фоне | services/metrikaService.js:96 |
| Telegram | 10 с | В ФОНЕ: outbox-таблица + воркер раз в 15 с (services/telegramNotificationsService.js:3, 35-40; server.js:55). Пользователь не ждёт | OK |
| Telegram «алерты о загрузках» | 10 с | middleware наблюдает, отправка отдельно, без блокировки ответа (uploadAlertsService.js) | OK |
| Почта (код входа) | connect 10 с, greeting 10 с, socket 15 с | await внутри запроса «получить код» — пользователь ждёт SMTP (emailAuthService.js:116) | служба emailDeliveryService.js:25-27 |

- Кеширование: тарифы/пакеты читаются из конфигурации (config/paymentPackages.js — не БД). Настройки админки — в env. Кеша нет у: `public-limits`, HTML публичных страниц (readFileSync на каждый заход, app.js:186), `buildSitemapXml`/`robots` (строки в памяти, генерация на каждый запрос, но она лёгкая). SEO-страницы: `injectSeoHead` обрабатывает строку на каждый запрос (seo.js:86), HTML читается с диска каждый раз. Кеш в памяти по ключу «путь + mtime» — выигрыш слабый–средний (ОС кеширует файл, но чтение синхронное блокирует event loop), трудоёмкость малая, риск малый (инвалидировать при деплое — рестарт pm2 уже сбрасывает память).

## 7. Мониторинг и измерение скорости (пункт 7)

- Есть: `createRequestTimer` (server/utils/performanceLog.js) — печатает в консоль JSON-шаги (`elapsedMs`, `stepMs`) только для загрузки и распознавания фото/гостя (`photo-upload`, `photo-process`, guestRoutes.js). Логи → pm2 logs; сводной статистики нет.
- Есть: таблицы `llm_attempt_events` и `table_processing_attempts` — длительности вызовов GPT/таблиц (миграции 031, 043); админка показывает сводку (services/llmAttemptSummaryService.js). Это лучший ИСТОЧНИК реальных цифр по времени GPT на боевой базе.
- Есть: `/api/monitor/health` (проверка доступности базы) — docs/MONITORING.md.
- Нет: времени ответа по обычным роутам, медленных SQL, логирования `statement_timeout`, метрики занятости пула (`pool.totalCount/waitingCount`), метрики event loop lag. `app.js` не пишет access-лог (за него отвечает nginx — формат и поле `$request_time` проверить: в docs/NGINX_UPLOAD_DIAGNOSTICS.md есть пример отдельного формата только для загрузок).

## 8. Находки по выигрышу и трудоёмкости

Сортировка: сначала по ожидаемому выигрышу, внутри — по трудоёмкости. «Оценка» = вывод из кода, не из замеров.

| № | Находка | Выигрыш | Труд. | Риск |
|---|---|---|---|---|
| A | Включить gzip для API и HTML/JS/CSS (nginx или `compression` в app.js:~98). Большие ответы: список архива, `/api/photos-metadata` | сильный (если nginx ещё не сжимает) | малая | малый; сначала проверить nginx, чтобы не сжимать дважды |
| B | Статика Vite: длинный кеш (`max-age=31536000, immutable`) для `assets/*` (app.js:177) — меньше условных запросов на каждый заход | средний | малая | малый; только для файлов с хешем в имени |
| C | Кеш HTML публичных страниц в памяти вместо `readFileSync` на каждый запрос (app.js:186) | слабый–средний | малая | малый |
| D | Кеш `/api/public-limits` на несколько минут (publicLimitsService.js) — убрать запрос к `information_schema` на каждый заход | средний | малая | малый |
| E | Не ходить в базу за `users` на каждый запрос: либо кеш в памяти на 5–10 с с сбросом при изменении баланса, либо хранить в сессии нужный минимум; не делать deserialize для `/api/presence`, статики, картинок | средний–сильный при росте пользователей (оценка) | средняя | средний: баланс и блокировка пользователей должны оставаться актуальными |
| F | Индекс `photos (user_id, filename)` (самый частый поиск по photos) | слабый–средний (зависит от архива пользователя) | малая | малый; `CONCURRENTLY` |
| G | `/api/photos-metadata` и `listPhotosByUser`: не тянуть `ocr_text`, `clean_text`, `formatted_content`, `table_content`, `corrections` для списка (если маршрут ещё используется) | сильный при большом архиве | средняя | средний: может сломать клиента |
| H | Список архива `/api/documents`: тот же вопрос — в `searchPages` уходит полный текст всех страниц всех документов (documentService.js:51-54). Решение автора (design:35); пересмотр только по замеру размера ответа | сильный при больших архивах (оценка) | большая | высокий: меняет поведение поиска на клиенте |
| I | Файлы картинок: `Cache-Control: private, max-age=…` для `/api/photos/:id/file` вместо повторных проверок при каждом показе | слабый–средний | малая | малый |
| J | Пул БД: задать `max`, `connectionTimeoutMillis`, `statement_timeout`, `idleTimeoutMillis`; логировать `pool.waitingCount`. Отдельно: ограничить количество одновременных вызовов GPT/таблиц (семафор) | средний (защита от «встало всё») | малая–средняя | средний: подбирать числа по замеру |
| K | `POST /api/photos/:id/tables` держит соединение основного пула на время вызова ИИ (photoRoutes.js:248, 288). Брать отдельное/lock-соединение как у `withAccountOperation` | средний при росте платной таблицы (оценка) | средняя | средний |
| L | Асинхронное чтение картинки + base64 (aiService.js:306, ocrService.js:83) вместо `readFileSync` | слабый | малая | малый |
| M | Сессии в PostgreSQL/Redis (нужно только если захотите несколько процессов или не терять входы при деплое) | на скорость слабый, на устойчивость сильный | средняя | средний |
| N | Админка пользователей: убрать `count(*) from photos` из CTE `filtered` для всех пользователей (adminUsersRepository.js:75-77) и кешировать общую сводку | слабый для сайта, средний для админки | средняя | малый |
| O | Распознавание вынести в фоновую очередь (ответ сразу, опрос статуса) — главный архитектурный выигрыш по ощущению «не висит», но это большая переделка | сильный по ощущению, не по времени | большая | высокий |
| P | Замеры времени запросов (middleware с `process.hrtime` + лог медленных >500 мс), `pg_stat_statements` | основа для всего остального | малая | малый |

Нет смысла предлагать: автоповтор и параллельную загрузку страниц (осознанно отвергнуты автором). Транзакции с внешними HTTP внутри `BEGIN` — не найдены (см. п. 4).

## 9. Что замерить на боевом сервере до правок

1. Время ответа роутов: поле `$request_time` и `$upstream_response_time` в nginx (собрать за 1–3 дня) по группам: `/`, статика `/assets/*`, `/api/public-limits`, `/api/documents`, `/api/photos-metadata`, `/api/upload`, `/api/photos/*/process`, `/api/guest/upload`. Смотреть p50/p95, не среднее.
2. `pg_stat_statements` (расширение; нужно включить `shared_preload_libraries`, при Timeweb Managed DB — через панель): топ-20 по `total_exec_time` и по `mean_exec_time`, и по `calls`. Ожидаемые подозреваемые: `select * from users where id=$1` (calls), `select ... from information_schema.columns` (calls), `loadDocuments` (mean), запросы админки (mean).
3. `EXPLAIN (ANALYZE, BUFFERS)` для: `select * from photos where filename=$1 and user_id=$2`; `select * from photos where user_id=$1 order by created_at desc`; запрос `loadDocuments` (documentsRepository.js:12-29) для самого «тяжёлого» пользователя; запрос `adminUsersRepository` (строки 75-99); поиск пользователя по email (emailAuth).
4. Размеры: `select relname, n_live_tup, pg_size_pretty(pg_total_relation_size(relid)) from pg_stat_user_tables order by pg_total_relation_size(relid) desc;` — и отдельно размер `photos`, `guest_documents`, `document_ocr_layouts` (jsonb `artifact`), `llm_attempt_events`, `notification_outbox`, `email_login_codes` (нет ли роста без чистки).
5. Самые «тяжёлые» пользователи: число документов/страниц и суммарная длина текста (`sum(length(ocr_text)+length(clean_text))` по user_id). Размер JSON-ответа `/api/documents` у них (в браузере, вкладка Network, размер до и после gzip).
6. Пул и соединения: `select count(*), state from pg_stat_activity group by state;`, `max_connections`; в пике — сколько соединений от приложения (до 30: 10 основной + 20 lock-пул); логировать `pool.waitingCount`.
7. Блокировка event loop: `monitorEventLoopDelay()` (встроено в Node) или метрика pm2 (`pm2 monit` — CPU/память/event loop). Если CPU процесса упирается в 100% при нескольких загрузках — вопрос про второй процесс/сессии (п. M).
8. Время внешних вызовов: взять из существующих таблиц `llm_attempt_events` (длительность GPT, `duration_ms`) и `table_processing_attempts`; для OCR — из логов `[photo-process]`, шаги `ocr_started/ocr_finished` (stepMs), и `image_ai_started/finished`.
9. Включено ли сжатие и какие заголовки кеша отдаёт nginx: `curl -I -H "Accept-Encoding: gzip" https://word2you.ru/` и для файла `/assets/…`.
10. Частота `POST /api/presence` (клиент) × число онлайн = число запросов `select * from users`; частота `GET /api/public-limits`.

## 10. Что я не проверял (честно)

- Полностью маршруты guestRoutes.js (865 строк), paymentRoutes/paymentsRepository (вебхук и проверка платежа), usersRepository целиком, миграцию 019 (наличие индекса по email), migrate.js (транзакция на файл), emailDeliveryService.
- Конфигурацию nginx и pm2 (ecosystem) — их нет в репозитории; выводы про сжатие и кеш — только из кода.
- Реальные размеры данных и нагрузку — неизвестны (поэтому «оценка»).
