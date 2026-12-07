import { useEffect } from "react";
import { Link } from "react-router-dom";
import PageFooter from "../components/PageFooter";
import PromoRelatedLinks from "../components/PromoRelatedLinks";
import TableResultExample from "../components/TableResultExample";
import UploadActionIcon from "../components/UploadActionIcon";
import BatchPromoActions from "../components/BatchPromoActions";
import { captureAcquisitionContext } from "../services/analytics";
import { TABLE_UPLOAD_PATH } from "../utils/tableFlow";
import "./FeatureLanding.css";

export function FeatureHeader() {
  return <header className="landing-header"><Link className="landing-logo" to="/">Word2you <span>Записи</span></Link><nav className="landing-nav" aria-label="Возможности Word2you"><Link to="/about">О проекте</Link><Link to="/photo-to-text">Фото в текст</Link><Link to="/handwriting-to-text">Рукописный текст</Link><Link to="/batch-photo-to-text">Несколько фото</Link><Link to="/table-from-photo">Таблицы</Link></nav></header>;
}

const batchExamples = [
  ["marketplace-plan", "План на маркетплейс"],
  ["promotion", "План продвижения"],
  ["logistics", "Запись по логистике"]
];

function FeatureSteps({ heading, steps, eyebrow = "Как работает", id = "feature-steps-heading" }) {
  return (
    <section className="landing-section" aria-labelledby={id}>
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
      <p className="landing-eyebrow">Для нескольких страниц</p>
      <h1>Несколько фото страниц — в текст за одну загрузку</h1>
      <p>Загрузите фотографии конспектов, документов или заметок одним выбором. Каждая фотография станет отдельной записью с исходным изображением и распознанным текстом.</p>
      <BatchPromoActions placement="batch_hero" />
      <p className="feature-note">Несколько файлов можно выбрать после входа. Начать с одного фото можно без регистрации.</p>
    </section>
    <section className="landing-section" aria-labelledby="feature-steps">
      <h2 id="feature-steps">Как обработать несколько фотографий</h2>
      <ol className="feature-steps">
        <li><h3>Выберите фотографии для загрузки</h3><p>Выберите сразу несколько фото для загрузки. Доступно только после входа.</p></li>
        <li><h3>Дождитесь обработки</h3><p>Фотографии обрабатываются по очереди в пределах доступного остатка. Результаты сохраняются в архиве.</p></li>
        <li><h3>Проверьте каждую запись</h3><p>Откройте нужную страницу, сравните текст с фото и скопируйте результат. К архиву можно вернуться позже.</p></li>
      </ol>
    </section>
    <section className="landing-section" aria-labelledby="batch-examples"><h2 id="batch-examples">Несколько фотографий — один документ или отдельные записи</h2><p>Планы, конспекты и рабочие заметки можно хранить вместе в архиве. Ниже — примеры исходных страниц; результаты их распознавания можно посмотреть на странице рукописи.</p><div className="feature-examples">{batchExamples.map(([name, title]) => <figure key={name}><img src={`/handwriting-examples/${name}-photo.png`} alt={`Исходная рукописная страница: ${title}`} loading="lazy" /><figcaption>{title} → страница с распознанным текстом</figcaption></figure>)}</div><Link to="/handwriting-to-text">Распознавание рукописного текста с фото — примеры результата</Link></section>
    <section className="landing-split"><div><h2>Понятный объём и условия</h2><p>Перед большой загрузкой проверьте остаток обработок в аккаунте. Если его недостаточно, посмотрите доступные пакеты и стоимость продолжения.</p><Link to="/packages">Посмотреть пакеты</Link></div><div className="landing-usecases"><article className="landing-usecase"><h3>В один документ или отдельно</h3><p>После входа выберите: страницы одного документа или отдельные документы. Готовые одностраничные записи можно объединять бесплатно. 1 фото — 1 обработка.</p></article><article className="landing-usecase"><h3>Начните на телефоне, продолжите на компьютере</h3><p>После входа сохраните записи в архиве. Откройте тот же аккаунт на компьютере, чтобы проверить текст и перенести его в рабочий документ.</p></article></div></section>
    <PromoRelatedLinks />
    <section className="landing-final"><div><h2>Загрузите несколько страниц</h2><p>После входа выберите несколько фото. Каждое сохранится отдельной записью.</p></div><BatchPromoActions placement="batch_final" /></section>
    <PageFooter />
  </main>;
}
