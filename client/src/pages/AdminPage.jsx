import { useEffect, useMemo, useState } from "react";
import AdminAccessRequests from "../components/AdminAccessRequests";
import AdminGuestStorage from "../components/AdminGuestStorage";
import AdminTableStatistics from "../components/AdminTableStatistics";
import { createLatestLoader } from "../utils/latestLoader";
import AdminImprovementRequests from "../components/AdminImprovementRequests";
import AdminProcessingCredits from "../components/AdminProcessingCredits";
import AdminSettingsPanel from "../components/AdminSettingsPanel";
import AdminUsersTable from "../components/AdminUsersTable";
import { DEFAULT_USER_FILTERS, userRemaining } from "../utils/adminUsers.js";
import AdminUserDrawer from "../components/AdminUserDrawer";
import AdminGiftProcessing from "../components/AdminGiftProcessing";
import AdminDeleteAccount, { AdminAccountDeletionNotice } from "../components/AdminDeleteAccount";
import {
  createAdminManualProcessingCredit,
  getAdminAccessRequests,
  getAdminImprovementRequests,
  getAdminLlmAttempts,
  getAdminPresence,
  getAdminProcessingCredits,
  getAdminSession,
  getAdminSettings,
  getAdminUser,
  getAdminUsers,
  getAdminUsersSummary,
  loginAdmin,
  logoutAdmin,
  updateAdminAccessRequestStatus,
  updateAdminImprovementRequestStatus,
  updateAdminUserProcessingAccess
} from "../services/adminApi";
import { getProcessingUsageText } from "../utils/processingAccessText";
import "./AdminPage.css";

const METRIKA_COUNTER_ID = import.meta.env.VITE_YANDEX_METRIKA_ID || "109386353";
const LLM_AUDIENCE_LABELS = { guest: "Гости", free: "Бесплатные", paid: "Платные" };
const requestAverageFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });

function DocumentProviderRequestAverages({ summary, loading, error }) {
  return <section className="admin-report-card" aria-labelledby="admin-document-averages">
    <h3 id="admin-document-averages">В среднем на документ</h3>
    {error ? <p className="admin-error">Средние временно недоступны.</p>
      : loading ? <p className="admin-muted">Загрузка...</p> : summary?.documents ? <div className="admin-llm-summary__metrics">
      <span>Google OCR <strong>{requestAverageFormat.format(summary.googleOcr)}</strong></span>
      <span>Timeweb <strong>{requestAverageFormat.format(summary.timeweb)}</strong></span>
      <span>Документов в выборке <strong>{requestAverageFormat.format(summary.documents)}</strong></span>
    </div> : <p className="admin-muted">За этот период данных пока нет.</p>}
  </section>;
}
const LLM_PROVIDER_LABELS = { yandex: "Яндекс", openai: "OpenAI", timeweb: "Timeweb" };
const LLM_TRIGGER_LABELS = { upload: "загрузка", retry: "повтор", claim: "перенос", tables: "таблицы" };

function formatCompactDateTime(value) {
  if (!value) {
    return "—";
  }

  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Istanbul",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function getAcquisitionSourceLabel(context) {
  const source = String(context?.utm_source || "").toLowerCase();
  if (["yandex-direct", "ya-direct", "yandex_direct"].includes(source)) return "Директ";
  if (!source) return "Не определён";
  return context.utm_source;
}

function getDeviceLabel(user) {
  return [user.firstDeviceType, user.firstDeviceOs, user.firstDeviceBrowser]
    .filter(Boolean)
    .join(" · ") || "—";
}

function getDocumentStatusSummary(user) {
  return [
    `сейчас ${Number(user.documentsCount || 0)}`,
    `полностью обработано ${Number(user.documentsProcessedCount || 0)}`,
    `только OCR ${Number(user.documentsRecognizedCount || 0)}`,
    `ошибки ${Number(user.documentsErrorCount || 0)}`,
    `без текста ${Number(user.documentsNoTextCount || 0)}`,
    `в работе ${Number(user.documentsPendingCount || 0)}`,
    `из гостевого режима ${Number(user.documentsTransferredFromGuest || 0)}`
  ].join(" · ");
}

function getWebvisorUrl() {
  return `https://metrika.yandex.ru/stat/visor?period=week&id=${encodeURIComponent(METRIKA_COUNTER_ID)}`;
}

function getMetrikaVisitsLabel(user) {
  return user.metrikaVisitsStatus === "ok" && Number.isFinite(Number(user.metrikaVisitsCount))
    ? String(Number(user.metrikaVisitsCount))
    : "—";
}

function getMetrikaVisitsDescription(user) {
  if (!user.metrikaClientId) {
    return "Визиты: — · ClientID ещё не получен.";
  }

  if (user.metrikaVisitsStatus === "ok") {
    return `Визиты: ${getMetrikaVisitsLabel(user)} · с ${formatAccessDate(user.metrikaVisitsPeriodStart)}.`;
  }

  if (user.metrikaVisitsStatus === "not_configured" || user.metrikaVisitsStatus === "disabled") {
    return "Визиты: — · API Метрики не настроен.";
  }

  return "Визиты: — · Метрика временно недоступна.";
}

function formatAccessDate(value) {
  if (!value) {
    return "";
  }

  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Istanbul",
    day: "numeric",
    month: "numeric",
    year: "numeric"
  }).format(new Date(value));
}

function formatDateInputValue(value) {
  if (!value) {
    return "";
  }

  return new Date(value).toISOString().slice(0, 10);
}

function addOneMonth(value = new Date()) {
  const date = new Date(value);
  date.setMonth(date.getMonth() + 1);
  return date.toISOString().slice(0, 10);
}

function getProductAccessLabel(user) {
  if (user.processingEnabled) {
    return "Безлимитный доступ";
  }

  if (user.accessExpiresAt && new Date(user.accessExpiresAt).getTime() > Date.now()) {
    return `Без ограничений до ${formatAccessDate(user.accessExpiresAt)}`;
  }

  const remaining = Math.max(Number(user.processingQuota || 0) - Number(user.processingUsed || 0), 0);
  if (Number(user.giftProcessingQuota || 0) > 0) {
    const gifts = Math.max(Number(user.giftProcessingQuota) - Number(user.giftProcessingUsed || 0), 0);
    return `Доступно обработок: ${userRemaining(user)} · из них подарочных: ${gifts}`;
  }

  if (remaining > 0) {
    return `Пакет обработок: осталось ${remaining} из ${user.processingQuota}`;
  }

  return "Бесплатный пакет";
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="9" width="10" height="10" rx="2" ry="2" />
      <path d="M7 15H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function AdminCopyButton({ label, value }) {
  async function handleCopy() {
    if (!value) {
      return;
    }

    await navigator.clipboard.writeText(value);
  }

  return (
    <button className="admin-copy-button" type="button" onClick={handleCopy} title={label} aria-label={label}>
      <CopyIcon />
    </button>
  );
}

function AdminLogin({ onLogin }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    try {
      setLoading(true);
      setError("");
      await loginAdmin({ login, password });
      onLogin();
    } catch (adminError) {
      if (adminError.response?.status === 404) {
        setError("Админка выключена. Проверьте ADMIN_ENABLED и пароль в .env.");
      } else {
        setError("Не получилось войти. Проверьте логин и пароль.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="admin-page admin-page--centered">
      <form className="admin-login" onSubmit={handleSubmit}>
        <div>
          <p className="admin-login__eyebrow">Word2you</p>
          <h1 className="admin-login__title">Панель управления</h1>
        </div>

        <label className="admin-field">
          <span>Логин</span>
          <input value={login} onChange={(event) => setLogin(event.target.value)} autoComplete="username" />
        </label>

        <label className="admin-field">
          <span>Пароль</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </label>

        {error && <p className="admin-error">{error}</p>}

        <button className="admin-button admin-button--primary" type="submit" disabled={loading}>
          {loading ? "Проверяем..." : "Войти"}
        </button>
      </form>
    </main>
  );
}

function AdminUserDetails({ user, onSaved, onDeleted, onDirtyChange, onBusyChange, onGifted }) {
  const [processingEnabled, setProcessingEnabled] = useState(user.processingEnabled);
  const [processingQuota, setProcessingQuota] = useState(user.processingQuota);
  const [processingUsed, setProcessingUsed] = useState(user.processingUsed);
  const [accessExpiresAt, setAccessExpiresAt] = useState(formatDateInputValue(user.accessExpiresAt));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [giftDirty, setGiftDirty] = useState(false);
  const [giftBusy, setGiftBusy] = useState(false);
  const dirty = processingEnabled !== user.processingEnabled
    || Number(processingQuota) !== Number(user.processingQuota)
    || Number(processingUsed) !== Number(user.processingUsed)
    || accessExpiresAt !== formatDateInputValue(user.accessExpiresAt);
  useEffect(() => { onDirtyChange(dirty || giftDirty); }, [dirty, giftDirty, onDirtyChange]);
  useEffect(() => { onBusyChange(saving || giftBusy); }, [saving, giftBusy, onBusyChange]);

  useEffect(() => {
    if (!user) {
      return;
    }

    setProcessingEnabled(user.processingEnabled);
    setProcessingQuota(user.processingQuota);
    setProcessingUsed(user.processingUsed);
    setAccessExpiresAt(formatDateInputValue(user.accessExpiresAt));
  }, [user]);

  if (!user) {
    return (
      <section className="admin-user-details">
        <p className="admin-muted">Выберите пользователя слева.</p>
      </section>
    );
  }

  async function handleSave(event) {
    event.preventDefault();

    try {
      setSaving(true);
      setMessage("");
      const updatedUser = await updateAdminUserProcessingAccess(user.id, {
        processingEnabled,
        processingQuota,
        processingUsed,
        accessExpiresAt: accessExpiresAt || null
      });
      onSaved(updatedUser);
      setMessage("Изменения сохранены.");
    } catch {
      setMessage("Не удалось сохранить изменения.");
    } finally {
      setSaving(false);
    }
  }

  function setUnlimited() {
    setProcessingEnabled(true);
  }

  function unsetUnlimited() {
    setProcessingEnabled(false);
  }

  function setTrialLimit() {
    setProcessingEnabled(false);
    setProcessingQuota(5);
    setProcessingUsed(0);
  }

  function extendOneMonth() {
    setAccessExpiresAt(addOneMonth(accessExpiresAt || new Date()));
  }

  function clearAccessDate() {
    setAccessExpiresAt("");
  }

  function resetUsed() {
    setProcessingUsed(0);
  }

  function addPackage(amount) {
    setProcessingEnabled(false);
    setProcessingQuota((currentQuota) => Number(currentQuota || 0) + amount);
  }

  return (
    <section className="admin-user-details">
      <div className="admin-user-details__header">
        {user.avatarUrl && <img src={user.avatarUrl} alt="" />}
        <div>
          <div className="admin-user-details__title-row">
            <h2>{user.email || "Без email"}</h2>
            {user.email && <AdminCopyButton label="Скопировать email" value={user.email} />}
          </div>
          <p>{user.displayName || "Без имени"}</p>
          <div className="admin-user-details__title-row">
            <span>ID аккаунта: {user.id}</span>
            <AdminCopyButton label="Скопировать ID аккаунта" value={String(user.id)} />
          </div>
          <div className="admin-auth-providers" aria-label="Способы входа">
            {user.authProviders?.length > 0 ? (
              user.authProviders.map((provider) => (
                <span className="admin-auth-provider" key={provider}>{provider}</span>
              ))
            ) : (
              <span className="admin-muted">Способ входа не определён</span>
            )}
          </div>
        </div>
      </div>

      <div className="admin-stats">
        <div>
          <span>Документы сейчас</span>
          <strong>{user.documentsCount}</strong>
        </div>
        <div>
          <span>Обработано за всё время</span>
          <strong>{user.recordsProcessedTotal}</strong>
        </div>
        <div>
          <span>Регистрация</span>
          <strong>{formatCompactDateTime(user.createdAt)}</strong>
        </div>
        <div>
          <span>Последняя обработка</span>
          <strong>{formatCompactDateTime(user.lastProcessingAt)}</strong>
        </div>
      </div>

      <div className="admin-current-access">
        <span>История документов</span>
        <div className="admin-current-access__value">
          <div>
            <strong>
              {getDocumentStatusSummary(user)}
            </strong>
            <p className="admin-muted">
              Создано {user.documentsCreatedTotal} · удалено {user.documentsDeletedTotal}
            </p>
            {!user.documentsHistoryComplete && (
              <p className="admin-muted">Для старого аккаунта создания восстановлены по текущему архиву, прежние удаления неизвестны.</p>
            )}
          </div>
        </div>
      </div>

      <div className="admin-current-access">
        <span>Текущий доступ</span>
        <div className="admin-current-access__value">
          <div>
            <strong>{getProductAccessLabel({
              ...user,
              processingEnabled,
              processingQuota,
              processingUsed,
              accessExpiresAt
            })}</strong>
            <p className="admin-muted">
              {getProcessingUsageText({
                ...user,
                processingEnabled,
                processingQuota,
                processingUsed,
                accessExpiresAt
              })}
            </p>
          </div>
          <AdminCopyButton
            label="Скопировать статус доступа"
            value={getProductAccessLabel({
              ...user,
              processingEnabled,
              processingQuota,
              processingUsed,
              accessExpiresAt
            })}
          />
        </div>
      </div>

      <div className="admin-current-access">
        <span>Первое привлечение</span>
        <dl className="admin-analytics-details">
          <div><dt>Источник</dt><dd>{getAcquisitionSourceLabel(user.acquisitionContext)}</dd></div>
          <div><dt>Кампания</dt><dd>{user.acquisitionContext?.utm_campaign || "—"}</dd></div>
          <div><dt>Фраза</dt><dd>{user.acquisitionContext?.utm_term || "—"}</dd></div>
          <div><dt>Landing path</dt><dd>{user.acquisitionContext?.landing_path || "—"}</dd></div>
          <div><dt>Устройство</dt><dd>{getDeviceLabel(user)}</dd></div>
        </dl>
        {user.acquisitionContext && (
          <AdminCopyButton
            label="Скопировать полные UTM"
            value={JSON.stringify(user.acquisitionContext)}
          />
        )}
      </div>

      <div className="admin-current-access">
        <span>Яндекс Метрика</span>
        <div className="admin-current-access__value">
          <div>
            <strong>ClientID: {user.metrikaClientId || "ещё не получен"}</strong>
            <p className="admin-muted">{getMetrikaVisitsDescription(user)}</p>
          </div>
          {user.metrikaClientId && <AdminCopyButton label="Скопировать ClientID" value={user.metrikaClientId} />}
        </div>
        {user.metrikaClientId && (
          <a className="admin-button" href={getWebvisorUrl()} target="_blank" rel="noreferrer">
            Открыть Вебвизор
          </a>
        )}
      </div>

      <form className="admin-access-form" onSubmit={handleSave}>
        <fieldset disabled={giftBusy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <label className="admin-checkbox">
          <input
            type="checkbox"
            checked={processingEnabled}
            onChange={(event) => setProcessingEnabled(event.target.checked)}
          />
          <span>Безлимитная обработка</span>
        </label>

        <label className="admin-field">
          <span>Без ограничений до</span>
          <input
            type="date"
            value={accessExpiresAt}
            onChange={(event) => setAccessExpiresAt(event.target.value)}
          />
        </label>

        <div className="admin-access-form__grid">
          <label className="admin-field">
            <span>Всего обработок в пакетах</span>
            <input
              type="number"
              min="0"
              value={processingQuota}
              onChange={(event) => setProcessingQuota(Number(event.target.value || 0))}
            />
          </label>

          <label className="admin-field">
            <span>Использовано из пакетов</span>
            <input
              type="number"
              min="0"
              value={processingUsed}
              onChange={(event) => setProcessingUsed(Number(event.target.value || 0))}
            />
          </label>
        </div>

        <div className="admin-quick-actions">
          <div className="admin-action-group">
            <button className="admin-button" type="button" onClick={() => addPackage(50)}>
              Мини +50
            </button>
            <button className="admin-button" type="button" onClick={() => addPackage(150)}>
              Стандарт +150
            </button>
            <button className="admin-button" type="button" onClick={() => addPackage(500)}>
              Макси +500
            </button>
          </div>
          <div className="admin-action-group">
            <button className="admin-button" type="button" onClick={extendOneMonth}>
              Продлить на 1 месяц
            </button>
            <button className="admin-button" type="button" onClick={clearAccessDate}>
              Сбросить дату
            </button>
          </div>
          <div className="admin-action-group">
            <button className="admin-button" type="button" onClick={setTrialLimit}>
              Лимит 5
            </button>
            <button className="admin-button" type="button" onClick={resetUsed}>
              Сбросить использовано
            </button>
          </div>
          <div className="admin-action-group admin-action-group--right">
            <button className="admin-button" type="button" onClick={setUnlimited}>
              Выдать безлимит
            </button>
            <button className="admin-button" type="button" onClick={unsetUnlimited}>
              Убрать безлимит
            </button>
          </div>
        </div>

        <div className="admin-form-footer">
          <button className="admin-button admin-button--primary" type="submit" disabled={saving}>
            {saving ? "Сохраняем..." : "Сохранить"}
          </button>
          {message && (
            <p className={message === "Изменения сохранены." ? "admin-success" : "admin-muted"}>
              {message}
            </p>
          )}
        </div>
        </fieldset>
      </form>

      <AdminGiftProcessing user={user} disabled={dirty || saving} onGifted={onGifted}
        onDirtyChange={setGiftDirty} onBusyChange={setGiftBusy} />
      <fieldset disabled={giftBusy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <AdminDeleteAccount key={user.id} user={user} onDeleted={onDeleted} />
      </fieldset>
    </section>
  );
}

function AdminDashboard({ onLogout }) {
  const [accountDeletion, setAccountDeletion] = useState(null);
  const [deletionRefreshError, setDeletionRefreshError] = useState("");
  const [users, setUsers] = useState([]);
  const [usersSummary, setUsersSummary] = useState({ usersCount: 0, documentsCount: 0, multipageDocumentsCount: 0 });
  const [userFilters, setUserFilters] = useState({ ...DEFAULT_USER_FILTERS });
  const [userPage, setUserPage] = useState({ total: 0, page: 1, pageSize: 25 });
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState("");
  const [usersRefresh, setUsersRefresh] = useState(0);
  const [detailsError, setDetailsError] = useState("");
  const [detailsDirty, setDetailsDirty] = useState(false);
  const [detailsBusy, setDetailsBusy] = useState(false);
  const [detailsRefresh, setDetailsRefresh] = useState(0);
  const [improvementFilterLabel, setImprovementFilterLabel] = useState(null);
  const [accessRequests, setAccessRequests] = useState([]);
  const [processingCredits, setProcessingCredits] = useState([]);
  const [improvementRequests, setImprovementRequests] = useState([]);
  const [improvementUserFilterId, setImprovementUserFilterId] = useState(null);
  const [settings, setSettings] = useState(null);
  const [presence, setPresence] = useState(null);
  const [llmHours, setLlmHours] = useState(24);
  const [llmSummary, setLlmSummary] = useState(null);
  const [llmSummaryError, setLlmSummaryError] = useState(false);
  const [activeTab, setActiveTabState] = useState("overview");
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [savedUserId, setSavedUserId] = useState(null);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [creditsLoading, setCreditsLoading] = useState(true);
  const [improvementsLoading, setImprovementsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const selectedId = selectedUserId;

  useEffect(() => {
    async function loadAdminData() {
      try {
        setLoading(true);
        setRequestsLoading(true);
        setCreditsLoading(true);
        setImprovementsLoading(true);
        setError("");
        const [loadedUsers, loadedRequests, loadedSettings, loadedCredits, loadedImprovements] = await Promise.all([
          getAdminUsersSummary(),
          getAdminAccessRequests(),
          getAdminSettings(),
          getAdminProcessingCredits(),
          getAdminImprovementRequests()
        ]);
        setUsersSummary(loadedUsers);
        setAccessRequests(Array.isArray(loadedRequests) ? loadedRequests : []);
        setSettings(loadedSettings);
        setProcessingCredits(Array.isArray(loadedCredits) ? loadedCredits : []);
        setImprovementRequests(Array.isArray(loadedImprovements) ? loadedImprovements : []);
      } catch {
        setError("Не удалось загрузить данные админки.");
      } finally {
        setLoading(false);
        setRequestsLoading(false);
        setCreditsLoading(false);
        setImprovementsLoading(false);
      }
    }

    loadAdminData();
  }, []);

  useEffect(() => {
    if (activeTab !== "users") return undefined;
    let active = true;
    setUsersLoading(true);
    setUsersError("");
    const timer = window.setTimeout(async () => {
      if (userFilters.registered === "custom" && (!userFilters.from || !userFilters.to || userFilters.from > userFilters.to)) {
        if (active) { setUsersError("Выберите корректный диапазон дат."); setUsersLoading(false); }
        return;
      }
      try {
        const result = await getAdminUsers(userFilters);
        if (!active) return;
        setUsers(result.users);
        setUserPage({ total: result.total, page: result.page, pageSize: result.pageSize });
        if (result.page !== userFilters.page) setUserFilters(current => ({ ...current, page: result.page }));
      } catch {
        if (active) setUsersError("Не удалось загрузить пользователей.");
      } finally { if (active) setUsersLoading(false); }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [activeTab, userFilters, usersRefresh]);

  useEffect(() => {
    if (!usersRefresh) return undefined;
    let active = true;
    getAdminUsersSummary().then(result => { if (active) setUsersSummary(result); })
      .catch(() => { if (active) setDeletionRefreshError("Не удалось обновить общие показатели. Обновите страницу."); });
    return () => { active = false; };
  }, [usersRefresh]);

  useEffect(() => {
    if (!detailsDirty) return undefined;
    const warn = event => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [detailsDirty]);

  useEffect(() => {
    let cancelled = false;

    if (!selectedId) {
      setSelectedUser(null);
      return () => {
        cancelled = true;
      };
    }

    async function loadUser() {
      setSelectedUser(null);
      setDetailsError("");
      try {
        const user = await getAdminUser(selectedId);
        if (!cancelled) setSelectedUser(user);
      } catch (failure) {
        if (!cancelled) setDetailsError(failure.response?.status === 404
          ? "Пользователь больше не существует." : "Не удалось загрузить карточку пользователя.");
      }
    }

    loadUser();

    return () => {
      cancelled = true;
    };
  }, [selectedId, detailsRefresh]);

  useEffect(() => {
    if (activeTab !== "users") return undefined;
    let active = true;
    async function refreshPresence() {
      try {
        const result = await getAdminPresence();
        if (active) setPresence(result);
      } catch {
        if (active) setPresence(null);
      }
    }
    refreshPresence();
    const interval = window.setInterval(refreshPresence, 30000);
    return () => { active = false; window.clearInterval(interval); };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "overview") return undefined;
    const loader = createLatestLoader(() => getAdminLlmAttempts(llmHours),
      (result) => { setLlmSummary(result); setLlmSummaryError(false); },
      () => { setLlmSummary(null); setLlmSummaryError(true); });
    setLlmSummary(null);
    loader.refresh();
    const interval = window.setInterval(loader.refresh, 60000);
    return () => { loader.dispose(); window.clearInterval(interval); };
  }, [activeTab, llmHours]);

  const usersCount = usersSummary.usersCount;
  const documentsCount = usersSummary.documentsCount;
  const safeAccessRequests = useMemo(() => (Array.isArray(accessRequests) ? accessRequests : []), [accessRequests]);
  const newAccessRequestsCount = useMemo(
    () => safeAccessRequests.filter((request) => request.status === "new").length,
    [safeAccessRequests]
  );
  const paidCreditsCount = useMemo(
    () => processingCredits.filter((credit) => credit.source === "yookassa").length,
    [processingCredits]
  );
  const newImprovementRequestsCount = useMemo(
    () => improvementRequests.filter((request) => request.status === "submitted").length,
    [improvementRequests]
  );
  const improvementCountsByUser = useMemo(() => {
    const counts = new Map();

    improvementRequests.forEach((request) => {
      if (!request.userId) {
        return;
      }

      counts.set(request.userId, (counts.get(request.userId) || 0) + 1);
    });

    return counts;
  }, [improvementRequests]);

  const requestCountsByUser = useMemo(() => {
    const counts = new Map();
    for (const request of safeAccessRequests) {
      if (request.userId && request.status === "new") counts.set(request.userId, (counts.get(request.userId) || 0) + 1);
    }
    return counts;
  }, [safeAccessRequests]);
  const filteredImprovementRequests = useMemo(
    () => improvementUserFilterId
      ? improvementRequests.filter((request) => String(request.userId) === String(improvementUserFilterId))
      : improvementRequests,
    [improvementRequests, improvementUserFilterId]
  );
  const improvementFilterUser = useMemo(
    () => users.find((user) => String(user.id) === String(improvementUserFilterId)) || improvementFilterLabel,
    [improvementUserFilterId, users, improvementFilterLabel]
  );

  function handleSaved(updatedUser) {
    setSelectedUser(current => ({ ...current, ...updatedUser }));
    setSavedUserId(updatedUser.id);
    setUsers((currentUsers) => currentUsers.map((user) => (user.id === updatedUser.id ? updatedUser : user)));

    window.setTimeout(() => {
      setSavedUserId((currentSavedUserId) => (currentSavedUserId === updatedUser.id ? null : currentSavedUserId));
    }, 3500);
  }

  function handleGifted(updatedUser) {
    handleSaved(updatedUser);
    getAdminProcessingCredits().then(setProcessingCredits).catch(() => {
      setDeletionRefreshError("Подарок начислен. Обновите страницу для обновления общей истории начислений.");
    });
  }

  function handleDeleted(userId, result) {
    setSelectedUserId(null);
    setSelectedUser(null);
    setDetailsDirty(false);
    setSavedUserId(null);
    setActiveTab("users");
    setUsers((current) => current.filter((user) => String(user.id) !== String(userId)));
    setAccessRequests((current) => current.filter((request) => String(request.userId) !== String(userId)));
    setProcessingCredits((current) => current.filter((credit) => String(credit.userId) !== String(userId)));
    setImprovementRequests((current) => current.filter((request) => String(request.userId) !== String(userId)));
    setImprovementUserFilterId(null);
    setAccountDeletion(result);
    setDeletionRefreshError("");
    setUsersRefresh(current => current + 1);
    Promise.all([getAdminAccessRequests(), getAdminProcessingCredits(), getAdminImprovementRequests()])
      .then(([requests, credits, improvements]) => {
        setAccessRequests(requests); setProcessingCredits(credits); setImprovementRequests(improvements);
      }).catch(() => setDeletionRefreshError("Аккаунт удалён. Не удалось обновить список; обновите страницу."));
  }

  function closeUser() {
    if (detailsBusy) return false;
    if (detailsDirty && !window.confirm("Изменения не сохранены. Закрыть карточку без сохранения?")) return false;
    setSelectedUserId(null);
    setSelectedUser(null);
    setDetailsDirty(false);
    return true;
  }

  function setActiveTab(tab) {
    if (tab !== "users" && selectedId && !closeUser()) return;
    setActiveTabState(tab);
  }

  function handleSelectUser(userId) {
    if (selectedId && String(selectedId) !== String(userId) && !closeUser()) return;
    setSavedUserId(null);
    setSelectedUserId(userId);
    setActiveTab("users");
  }

  function handleShowUserImprovements(userId) {
    setImprovementFilterLabel(users.find(user => String(user.id) === String(userId)) || { id: userId });
    setImprovementUserFilterId(userId);
    setActiveTab("improvements");
  }

  async function handleMarkRequestReviewed(requestIds) {
    const ids = Array.isArray(requestIds) ? requestIds : [requestIds];
    const updatedRequests = await Promise.all(
      ids.map((requestId) => updateAdminAccessRequestStatus(requestId, "reviewed"))
    );
    const updatedById = new Map(updatedRequests.map((request) => [request.id, request]));

    setAccessRequests((currentRequests) => (
      (Array.isArray(currentRequests) ? currentRequests : [])
        .map((request) => (updatedById.has(request.id) ? updatedById.get(request.id) : request))
    ));
  }

  async function handleGrantPackage(userId, packageTitle, amount, requestIds) {
    if (!userId || !amount) {
      return;
    }

    const creditResult = await createAdminManualProcessingCredit(userId, {
      packageTitle,
      amount,
      note: `Ручное начисление по заявке: пакет «${packageTitle}»`
    });
    const updatedUser = creditResult?.user || await getAdminUser(userId);

    setSelectedUser(updatedUser);
    setSelectedUserId(userId);
    setSavedUserId(userId);
    setUsers((currentUsers) => currentUsers.map((item) => (item.id === userId ? updatedUser : item)));
    setUsersRefresh(current => current + 1);
    setProcessingCredits(Array.isArray(creditResult?.credits) ? creditResult.credits : []);
    await handleMarkRequestReviewed(requestIds);

    window.setTimeout(() => {
      setSavedUserId((currentSavedUserId) => (currentSavedUserId === userId ? null : currentSavedUserId));
    }, 3500);

    console.info(`Granted package ${packageTitle} to user ${userId}`);
  }

  async function handleTakeImprovementInReview(requestId) {
    const updated = await updateAdminImprovementRequestStatus(requestId, "in_review");
    setImprovementRequests((current) => current.map((request) => (
      String(request.id) === String(updated.id) ? { ...request, ...updated } : request
    )));
    return updated;
  }

  function handleCompleteImprovement(updated) {
    setImprovementRequests((current) => current.map((request) => (
      String(request.id) === String(updated.id) ? { ...request, ...updated } : request
    )));
  }

  async function handleLogout() {
    if (!closeUser()) return;
    await logoutAdmin();
    onLogout();
  }

  return (
    <main className="admin-page">
      <header className="admin-topbar">
        <div>
          <a className="admin-site-link" href="/" target="_blank" rel="noreferrer">
            Word2you
          </a>
          <h1>Панель управления</h1>
          <a className="admin-site-link" href="/admin-control/ocr-check">Проверка контрольных фотографий</a>
        </div>
        <button className="admin-button" type="button" onClick={handleLogout}>
          Выйти
        </button>
      </header>

      <nav className="admin-tabs" aria-label="Разделы админки">
        <button
          className={`admin-tabs__button ${activeTab === "overview" ? "admin-tabs__button--active" : ""}`}
          type="button"
          onClick={() => setActiveTab("overview")}
        >
          Обзор
        </button>
        <button
          className={`admin-tabs__button ${activeTab === "users" ? "admin-tabs__button--active" : ""}`}
          type="button"
          onClick={() => setActiveTab("users")}
        >
          Пользователи
        </button>
        <button
          className={`admin-tabs__button ${activeTab === "requests" ? "admin-tabs__button--active" : ""}`}
          type="button"
          onClick={() => setActiveTab("requests")}
        >
          Заявки
        </button>
        <button
          className={`admin-tabs__button ${activeTab === "credits" ? "admin-tabs__button--active" : ""}`}
          type="button"
          onClick={() => setActiveTab("credits")}
        >
          Начисления
        </button>
        <button
          className={`admin-tabs__button ${activeTab === "improvements" ? "admin-tabs__button--active" : ""}`}
          type="button"
          onClick={() => {
            setImprovementUserFilterId(null);
            setActiveTab("improvements");
          }}
        >
          Улучшения{newImprovementRequestsCount > 0 ? ` · ${newImprovementRequestsCount}` : ""}
        </button>
      </nav>

      <section className="admin-overview">
        <button type="button" onClick={() => setActiveTab("users")}>
          <span>Пользователи</span>
          <strong>{usersCount}</strong>
        </button>
        <button type="button" onClick={() => setActiveTab("overview")}>
          <span>Записи</span>
          <strong>{documentsCount}</strong>
        </button>
        <button type="button" onClick={() => setActiveTab("overview")}
          title="Документы в архивах пользователей, в которых сейчас не менее двух страниц.">
          <span>Многостраничные сейчас</span>
          <strong>{usersSummary.multipageDocumentsCount ?? 0}</strong>
        </button>
        <button type="button" onClick={() => setActiveTab("requests")}>
          <span>Новые заявки</span>
          <strong>{newAccessRequestsCount}</strong>
        </button>
        <button type="button" onClick={() => setActiveTab("credits")}>
          <span>Оплаты ЮKassa</span>
          <strong>{paidCreditsCount}</strong>
        </button>
        <button type="button" onClick={() => {
          setImprovementUserFilterId(null);
          setActiveTab("improvements");
        }}>
          <span>Новые улучшения</span>
          <strong>{newImprovementRequestsCount}</strong>
        </button>
      </section>

      {accountDeletion && <AdminAccountDeletionNotice key={accountDeletion.jobId} deletion={accountDeletion} />}
      {deletionRefreshError && <p className="admin-muted">{deletionRefreshError}</p>}
      {loading ? (
        <p className="admin-muted">Загрузка...</p>
      ) : error ? (
        <p className="admin-error">{error}</p>
      ) : (
        <>
          {activeTab === "overview" && (
            <>
              <section className="admin-llm-summary" aria-label="Обработка и очистка">
                <div className="admin-llm-summary__heading">
                  <h2>Обработка и очистка</h2>
                  <label>Период
                    <select value={llmHours} onChange={(event) => setLlmHours(Number(event.target.value))}>
                      <option value={24}>24 часа</option>
                      <option value={48}>48 часов</option>
                      <option value={168}>7 дней</option>
                      <option value={720}>30 дней</option>
                    </select>
                  </label>
                </div>
                <div className="admin-report-grid">
                  <section className="admin-report-card" aria-labelledby="admin-llm-attempts">
                    <h3 id="admin-llm-attempts">Вызовы LLM</h3>
                    {llmSummaryError ? <p className="admin-error">Статистика LLM временно недоступна.</p> :
                      !llmSummary ? <p className="admin-muted">Загрузка...</p> : (
                      <>
                        <div className="admin-llm-summary__metrics">
                          <span>Вызовы <strong>{llmSummary.totals.attempts}</strong></span>
                          <span>Из них для таблиц <strong>{llmSummary.groups.reduce((count, group) => count + (group.trigger === "tables" ? group.attempts : 0), 0)}</strong></span>
                          <span>Успешно <strong>{llmSummary.totals.successes}</strong></span>
                          <span>Таймауты <strong>{llmSummary.totals.timeouts}</strong></span>
                          <span>Другие ошибки <strong>{llmSummary.totals.otherErrors}</strong></span>
                          <span>Успех <strong>{llmSummary.totals.successPercent === null ? "—" : `${llmSummary.totals.successPercent}%`}</strong></span>
                        </div>
                        {llmSummary.groups.length > 0 && (
                          <div className="admin-llm-summary__details">
                            {llmSummary.groups.map((group) => (
                              <p key={`${group.audience}-${group.provider}-${group.trigger}`}>
                                {LLM_AUDIENCE_LABELS[group.audience] || group.audience} · {LLM_PROVIDER_LABELS[group.provider] || group.provider} · {LLM_TRIGGER_LABELS[group.trigger] || group.trigger}: попыток {group.attempts}, успешно {group.successes}, таймаутов {group.timeouts}, других ошибок {group.otherErrors}, среднее {group.averageDurationMs} мс
                              </p>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </section>
                  <DocumentProviderRequestAverages summary={llmSummary?.documentProviderRequests}
                    loading={!llmSummary} error={llmSummaryError} />
                  <AdminTableStatistics hours={llmHours} />
                  <AdminGuestStorage hours={llmHours} />
                </div>
              </section>
              <AdminSettingsPanel settings={settings} />
            </>
          )}

          {activeTab === "requests" && (
            <AdminAccessRequests
              requests={safeAccessRequests}
              loading={requestsLoading}
              onGrantPackage={handleGrantPackage}
              onMarkReviewed={handleMarkRequestReviewed}
              onSelectUser={handleSelectUser}
            />
          )}

          {activeTab === "credits" && (
            <AdminProcessingCredits
              credits={processingCredits}
              loading={creditsLoading}
              onSelectUser={handleSelectUser}
            />
          )}

          {activeTab === "improvements" && (
            <AdminImprovementRequests
              requests={filteredImprovementRequests}
              loading={improvementsLoading}
              onTakeInReview={handleTakeImprovementInReview}
              onComplete={handleCompleteImprovement}
              onSelectUser={handleSelectUser}
              filterUser={improvementFilterUser}
              onClearUserFilter={() => setImprovementUserFilterId(null)}
            />
          )}

          {activeTab === "users" && (
            <>
              <div className="admin-presence" aria-live="polite">
                <span>Сейчас на сайте: <strong>{presence ? presence.total : "—"}</strong></span>
                <span>авторизованных: <strong>{presence ? presence.authenticated : "—"}</strong></span>
                <span>с оплатой и остатком: <strong>{presence ? presence.paid : "—"}</strong></span>
              </div>
              <p className="admin-muted admin-presence__hint">Активны за последние 2 минуты. Оплаченный статус — оценка по общей квоте.</p>
              <div>
                <AdminUsersTable
                  users={users}
                  savedUserId={savedUserId}
                  improvementCountsByUser={improvementCountsByUser}
                  requestCountsByUser={requestCountsByUser} webvisorUrl={getWebvisorUrl()}
                  onSelectUser={handleSelectUser}
                  onShowImprovements={handleShowUserImprovements}
                  total={userPage.total} page={userPage.page} pageSize={userPage.pageSize}
                  filters={userFilters} onFilters={setUserFilters} loading={usersLoading} error={usersError}
                  onRetry={() => setUsersRefresh(current => current + 1)}
                />
                {selectedId && <AdminUserDrawer key={selectedId} userId={selectedId} onClose={closeUser}>
                  {detailsError ? <p role="alert" className="admin-error">{detailsError}
                    <button type="button" className="admin-button" onClick={() => setDetailsRefresh(current => current + 1)}>Повторить</button></p>
                    : selectedUser && String(selectedUser.id) === String(selectedId)
                      ? <AdminUserDetails key={selectedId} user={selectedUser} onSaved={handleSaved} onDeleted={handleDeleted}
                          onDirtyChange={setDetailsDirty} onBusyChange={setDetailsBusy} onGifted={handleGifted} />
                      : <p role="status">Загрузка карточки…</p>}
                </AdminUserDrawer>}
              </div>
            </>
          )}
        </>
      )}
    </main>
  );
}

function AdminPage() {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  async function checkSession() {
    try {
      setChecking(true);
      const session = await getAdminSession();
      setAuthenticated(Boolean(session.authenticated));
    } catch {
      setAuthenticated(false);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    checkSession();
  }, []);

  if (checking) {
    return <main className="admin-page admin-page--centered">Загрузка...</main>;
  }

  if (!authenticated) {
    return <AdminLogin onLogin={checkSession} />;
  }

  return <AdminDashboard onLogout={() => setAuthenticated(false)} />;
}

export default AdminPage;
