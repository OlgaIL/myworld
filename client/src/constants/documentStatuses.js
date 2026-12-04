export const AI_UNAVAILABLE_MESSAGE = "Описание и оформление временно недоступны. Обработка не списана. Попробуйте повторить обработку.";
export const AI_CONNECTION_UNAVAILABLE_MESSAGE = "Текст распознан. Из-за проблем со связью описание и оформление временно недоступны. Обработка не списана. Повторите обработку немного позже.";
export const NO_PROCESSING_CREDITS_STATUS = "Фото сохранено · без обработки";
export const NO_PROCESSING_CREDITS_MESSAGE = "Доступно 0 обработок. После пополнения пакета сможете распознать текст на сохранённых фото.";

export function getAiUnavailableMessage(error) {
  const connectionFailure = typeof error === "string"
    && /^(?:Timeweb:\s*)?TIMEWEB_(?:NETWORK_ERROR|TIMEOUT)$/.test(error.trim());
  return connectionFailure ? AI_CONNECTION_UNAVAILABLE_MESSAGE : AI_UNAVAILABLE_MESSAGE;
}

export const GUEST_DOCUMENT_STATUS_META = {
  uploaded: {
    label: "Загружается",
    badgeClassName: "gallery__status-badge--processing",
    emptyText: "Текст еще обрабатывается.",
    ctaLabel: "Войти в кабинет",
    ctaHint: "После входа запись сохранится в вашем списке."
  },
  processing: {
    label: "Обработка",
    badgeClassName: "gallery__status-badge--processing",
    emptyText: "Текст еще обрабатывается.",
    ctaLabel: "Войти в кабинет",
    ctaHint: "После входа запись сохранится в вашем списке."
  },
  processed: {
    label: "✓ Текст найден",
    badgeClassName: "gallery__status-badge--processed",
    emptyText: "Текст не найден.",
    ctaLabel: "Войти и сохранить",
    ctaHint: "Текст найден. Войдите, чтобы увидеть текст целиком и сохранить запись."
  },
  recognized: {
    label: "Текст распознан",
    badgeClassName: "gallery__status-badge--warning",
    emptyText: "Текст распознан.",
    ctaLabel: "Войти и сохранить",
    ctaHint: "Войдите, чтобы сохранить запись и повторить обработку."
  },
  no_text: {
    label: "Текст не найден",
    badgeClassName: "gallery__status-badge--warning",
    emptyText: "Текст не найден.",
    ctaLabel: "Загрузить другую запись",
    ctaHint: "Попробуйте загрузить другое фото или скан, где текст виден четче."
  },
  error: {
    label: "Ошибка",
    badgeClassName: "gallery__status-badge--error",
    emptyText: "Не получилось прочитать запись.",
    ctaLabel: "Загрузить другую запись",
    ctaHint: "Сервис временно недоступен. Попробуйте загрузить другое фото или повторите попытку чуть позже."
  },
  claimed: {
    label: "✓ Сохранено",
    badgeClassName: "gallery__status-badge--processed",
    emptyText: "Текст не найден.",
    ctaLabel: "Войти в кабинет",
    ctaHint: "Гостевая загрузка без входа уже использована. Запись сохранена в кабинете. Войдите, чтобы открыть ее или загрузить новые записи."
  }
};

export function getGuestDocumentStatusMeta(status) {
  return GUEST_DOCUMENT_STATUS_META[status] || GUEST_DOCUMENT_STATUS_META.processed;
}

export const PHOTO_STATUS_META = {
  uploaded: {
    label: "Загружено",
    badgeClassName: "gallery__status-badge--uploaded"
  },
  processing: {
    label: "Обработка",
    badgeClassName: "gallery__status-badge--processing"
  },
  processed: {
    label: "✓ Текст загружен",
    badgeClassName: "gallery__status-badge--processed"
  },
  recognized: {
    label: "Текст распознан",
    badgeClassName: "gallery__status-badge--warning"
  },
  no_text: {
    label: "Текст не найден",
    badgeClassName: "gallery__status-badge--warning"
  },
  error: {
    label: "Ошибка",
    badgeClassName: "gallery__status-badge--error"
  }
};

export function getPhotoStatusMeta(status) {
  return PHOTO_STATUS_META[status] || null;
}

export const TEXT_QUALITY_META = {
  full_text: {
    label: "Цельный текст"
  },
  fragment: {
    label: "Фрагмент"
  },
  low_confidence: {
    label: "Нужно проверить"
  },
  no_meaningful_text: {
    label: "Нет понятного текста"
  }
};

export function getTextQualityMeta(textQuality) {
  return TEXT_QUALITY_META[textQuality] || null;
}
