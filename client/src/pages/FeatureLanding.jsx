import { useEffect } from "react";
import { Link } from "react-router-dom";
import PageFooter from "../components/PageFooter";
import PromoRelatedLinks from "../components/PromoRelatedLinks";
import TableResultExample from "../components/TableResultExample";
import BatchPromoActions from "../components/BatchPromoActions";
import FeatureExamplePhoto from "../components/FeatureExamplePhoto";
import UploadActionIcon from "../components/UploadActionIcon";
import DocumentScreenStyles from "../components/DocumentScreenStyles";
import { captureAcquisitionContext } from "../services/analytics";
import { TABLE_UPLOAD_PATH } from "../utils/tableFlow";

export function FeatureHeader() {
  return <header className="landing-header"><Link className="landing-logo" to="/">Word2you <span>Записи</span></Link><nav className="landing-nav" aria-label="Возможности Word2you"><Link to="/about">О проекте</Link><Link to="/photo-to-text">Фото в текст</Link><Link to="/screenshot-to-text">Скриншот в текст</Link><Link to="/handwriting-to-text">Рукописный текст</Link><Link to="/batch-photo-to-text">Несколько фото</Link><Link to="/table-from-photo">Таблицы</Link></nav></header>;
}

export function FeatureSteps({ heading, steps, eyebrow = "Как работает", id = "feature-steps-heading" }) {
  return (
    <section className="landing-section feature-steps-section" aria-labelledby={id}>
      <div className="landing-section__heading">
        {eyebrow && <p className="landing-eyebrow">{eyebrow}</p>}
        <h2 id={id}>{heading}</h2>
      </div>
      <div className="landing-steps feature-step-cards">
        {steps.map(([title, detail], index) => (
          <article className="landing-step" key={title}>
            <span>{index + 1}</span>
            <h3>{title}</h3>
            {detail && <p>{detail}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}

export function FeatureExampleArrow() {
  return (
    <div className="handwriting-showcase__connector feature-example__connector" aria-hidden="true">
      <svg viewBox="0 0 72 32" focusable="false">
        <path d="M2 16h62m-9-9 10 9-10 9" />
      </svg>
    </div>
  );
}

export function FeatureExampleResult({ label, title, children }) {
  return (
    <figure className="handwriting-showcase__stage">
      <DocumentScreenStyles />
      <figcaption>{label}</figcaption>
      <div className="feature-example__record">
        {title && <div className="feature-example__record-title">{title}</div>}
        <div className="document-page__text">
          <div className="document-page__text-tabs">
            <span className="document-page__text-tab document-page__text-tab--active">Текст</span>
          </div>
          <div className="document-page__formatted-content">{children}</div>
        </div>
      </div>
    </figure>
  );
}

const batchSteps = [
  ["Загрузите фотографии", "После входа выберите несколько снимков за один раз."],
  ["Соберите один документ", "Выберите «Страницы одного документа». У каждой страницы будет своё фото."],
  ["Скопируйте весь текст", "Откройте готовый документ и нажмите «Скопировать всё»."],
];

const batchPages = [
  {
    name: "logistics",
    title: "Основы логистики",
    width: 669,
    height: 769,
    textHeading: "Логистика",
    introduction: "Всего существует две формы работы:",
    items: ["FBO - Fulfilment by operator", "FBS - Fulfilment by seller"],
    paragraphs: [
      "Первый вариант означает, что ты загружаешь товар на склад маркетплейса, дальше площадка сама разрулит всё.",
      "Второй вариант означает отправку заказов со своего склада."
    ]
  },
  {
    name: "promotion",
    title: "План продвижения и текущие задачи",
    width: 769,
    height: 767,
    items: [
      "Включить продвижение: Например: реклама, скидки, распродажи и т.д.",
      "Проблемы: Пополнение склада, Договор с маркетплейсом",
      "Отзывы покупателей - на что нельзя забывать!!!"
    ]
  }
];

function BatchExample() {
  return (
    <section className="landing-section" aria-labelledby="batch-example-heading">
      <div className="landing-section__heading">
        <p className="landing-eyebrow">Реальный пример</p>
        <h2 id="batch-example-heading">Два фото в одном документе</h2>
      </div>
      <article className="handwriting-showcase feature-example batch-example" aria-labelledby="batch-document-heading">
        <h3 id="batch-document-heading" className="handwriting-showcase__title">Конспект о маркетплейсах</h3>
        {batchPages.map(({ name, title, width, height, textHeading, introduction, items, paragraphs = [] }, index) => (
          <section className={`batch-example__page batch-example__page--${name}`} key={name}>
            <h4 className="batch-example__page-title">Страница {index + 1}</h4>
            <div className="handwriting-showcase__comparison feature-example__comparison">
              <FeatureExamplePhoto
                src={`/handwriting-examples/${name}-photo.png`}
                label="Исходное фото"
                alt={`Рукописная заметка «${title}»`}
                width={width}
                height={height}
                zoomLabel={`Исходное фото · страница ${index + 1}`}
              />
              <FeatureExampleArrow />
              <FeatureExampleResult label="Текст страницы" title={title}>
                {textHeading && <p><strong>{textHeading}</strong></p>}
                {introduction && <p>{introduction}</p>}
                <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
                {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </FeatureExampleResult>
            </div>
          </section>
        ))}
      </article>
    </section>
  );
}

const tableQuestions = [
  ["Какие фото подойдут?", "Подойдут снимки в JPEG, PNG, WebP, HEIC и HEIF размером до 10 МБ. Фото с iPhone можно загрузить в исходном формате. Для распознавания выберите чёткий снимок без бликов."],
  ["Как вставить таблицу с фото в Word?", "Скопируйте таблицу из Word2you и при вставке в Word выберите «Сохранить исходное форматирование»."],
  ["Можно ли перенести прайс с фото в таблицу?", "Да, если на фото различимы строки и столбцы. Проверьте, что цены стоят рядом с нужными позициями."],
  ["Когда нужен вход?", "Фото можно загрузить без регистрации. Для восстановления таблицы нужно войти. Условия и доступные попытки видны в аккаунте."]
];

const tableSteps = [
  ["Загрузите фото таблицы"],
  ["Войдите и восстановите таблицу"],
  ["Проверьте и скопируйте в Word"]
];

function TableUploadAction() {
  return (
    <Link className="primary-upload-action feature-upload-action" to={TABLE_UPLOAD_PATH}>
      <UploadActionIcon />
      Загрузить фото таблицы
    </Link>
  );
}

function TableLanding() {
  return (
    <main className="landing-page feature-page">
      <FeatureHeader />
      <section className="feature-hero">
        <h1>Распознать таблицу по фото и перенести в Word</h1>
        <p>Получите таблицу со строками и столбцами, которую можно скопировать в Word и редактировать. Не нужно набирать каждую ячейку вручную.</p>
        <div className="table-promo-actions">
          <TableUploadAction />
          <a href="#table-result-example-heading">Посмотреть пример</a>
        </div>
        <p className="feature-note">Загрузить фото можно без регистрации. Восстановление таблицы доступно после входа.</p>
      </section>
      <section className="landing-section"><TableResultExample /></section>
      <FeatureSteps heading="Как перенести таблицу с фото в Word" steps={tableSteps} eyebrow={null} id="table-steps" />
      <section className="landing-section" aria-labelledby="table-faq">
        <h2 id="table-faq">Частые вопросы</h2>
        <div className="table-promo-faq">
          {tableQuestions.map(([question, answer]) => (
            <article key={question}>
              <h3>{question}</h3>
              <p>{answer}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="landing-final">
        <h2>Попробуйте на своей таблице</h2>
        <TableUploadAction />
      </section>
      <PromoRelatedLinks />
      <PageFooter />
    </main>
  );
}

export default function FeatureLanding({ kind }) {
  const batch = kind === "batch";
  useEffect(() => { captureAcquisitionContext(batch ? "batch_photo_to_text" : "table_from_photo"); }, [batch]);
  if (!batch) return <TableLanding />;

  return <main className="landing-page feature-page">
    <FeatureHeader />
    <section className="feature-hero">
      <h1>Соберите текст с нескольких фото в один документ</h1>
      <p>Загрузите сразу несколько страниц конспекта или документа. Word2you распознает текст и соберёт страницы вместе с исходными фото. Весь текст можно скопировать за один раз.</p>
      <BatchPromoActions placement="batch_hero" />
    </section>
    <BatchExample />
    <FeatureSteps heading="Три шага от нескольких фото до одного документа" steps={batchSteps} />
    <section className="landing-section landing-split" aria-labelledby="batch-archive-heading">
      <div>
        <h2 id="batch-archive-heading">От тетради на телефоне до текста на компьютере</h2>
        <p>Откройте тот же аккаунт на другом устройстве. Документ, текст и исходные снимки будут в архиве.</p>
      </div>
      <div className="landing-usecases">
        <article className="landing-usecase">
          <h3>Сохраните страницы вместе или по отдельности</h3>
          <p>Режим можно выбрать при загрузке. На одно фото расходуется одна обработка.</p>
        </article>
      </div>
    </section>
    <PromoRelatedLinks />
    <section className="landing-final"><div><h2>Загрузите несколько страниц</h2><p>Соберите их в одном документе или сохраните отдельными записями.</p></div><BatchPromoActions placement="batch_final" /></section>
    <PageFooter />
  </main>;
}
