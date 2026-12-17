import { useEffect } from "react";
import { Link } from "react-router-dom";
import FeatureExamplePhoto from "../components/FeatureExamplePhoto";
import PageFooter from "../components/PageFooter";
import PromoRelatedLinks from "../components/PromoRelatedLinks";
import UploadActionIcon from "../components/UploadActionIcon";
import { captureAcquisitionContext } from "../services/analytics";
import { FeatureExampleArrow, FeatureExampleResult, FeatureHeader, FeatureSteps } from "./FeatureLanding";

const WORD_SAMPLE_DOCUMENT_URL = "https://docs.google.com/document/d/15JKRTkYeO3cDYR5lNBVdoxk6BZwtLzck7xar87UWWI4/view";

const wordLines = [
  "В магазин привезли 3 т 250 кг картофеля, а капусты - на 24 ц меньше, чем картофеля. Спустя день в магазине осталось капусты 126 кг, а картофеля - на 6 ц 84 кг больше. Сколько продано за день картофеля и капусты отдельно?",
  "В саду было 28 рядов фруктовых деревьев. При расширении сада число рядов было доведено до 30, а число деревьев в каждом ряду увеличили на два. После чего число фруктовых деревьев увеличилось на 108. Сколько фруктовых деревьев стало в саду?"
];

const pages = {
  word: {
    source: "photo_to_word",
    heading: "Перенесите текст с фотографии в Word",
    intro: "Загрузите фото бумажного документа. Word2you распознает текст, который можно скопировать в Word и редактировать.",
    upload: "Загрузить фото документа",
    example: {
      heading: "Как выглядит текст после распознавания",
      src: "/seo-examples/word-source.jpg",
      label: "Исходное фото",
      alt: "Фото печатного листа «Решение текстовых задач» с двумя заданиями",
      width: 1031,
      height: 288
    },
    stepsHeading: "Три шага от фото до текста в Word",
    steps: [
      ["Загрузите фото", "Выберите снимок бумажного документа."],
      ["Скопируйте результат", "Если доступна вкладка «Оформленный», скопируйте текст из неё, чтобы перенести оформление."],
      ["Вставьте текст в Word", "Для оформленного текста выберите «Сохранить исходное форматирование»."],
    ]
  },
  screenshot: {
    source: "screenshot_to_text",
    heading: "Скопируйте текст со скриншота",
    intro: "Загрузите скриншот сообщения, слайда или окна программы. Word2you распознает текст, и его можно будет вставить в письмо, документ или заметку.",
    upload: "Загрузить скриншот",
    example: {
      src: "/seo-examples/pancakes-screenshot.png",
      label: "Исходный скриншот",
      alt: "Скриншот карточки с рецептом яблочных оладий",
    },
    stepsHeading: "Три шага от скриншота до текста",
    steps: [
      ["Сделайте скриншот", "Если нужен только фрагмент, обрежьте снимок."],
      ["Загрузите изображение", "Выберите сохранённый файл на телефоне или компьютере."],
      ["Скопируйте текст", "Перенесите его в документ, письмо или заметку."],
    ]
  }
};

function WordExample({ example }) {
  return (
    <section className="landing-section" aria-labelledby="single-image-example">
      <div className="landing-section__heading">
        <p className="landing-eyebrow">Реальный пример</p>
        <h2 id="single-image-example">{example.heading}</h2>
      </div>
      <article className="handwriting-showcase feature-example">
        <div className="handwriting-showcase__comparison feature-example__comparison">
          <FeatureExamplePhoto {...example} />
          <FeatureExampleArrow />
          <FeatureExampleResult label="Распознанный текст" title="Решение текстовых задач">
            <ol>{wordLines.map((line) => <li key={line}>{line}</li>)}</ol>
          </FeatureExampleResult>
        </div>
        <a className="feature-example__document-link" href={WORD_SAMPLE_DOCUMENT_URL}>
          Посмотреть текст в Google Документах
        </a>
      </article>
    </section>
  );
}

const recognitionExamples = [
  { id: "screenshot-link-example", key: "link", title: "Ссылки со скриншота", description: "Скопируйте адреса из инструкции вместе с параметрами ссылки." },
  { id: "screenshot-code-example", key: "python", title: "Код Python со скриншота", description: "Перенесите код в редактор с сохранением строк и отступов." },
  { id: "screenshot-formula-example", key: "trig", title: "Формулы в учебной задаче", description: "Скопируйте решение с дробями, степенями и корнями." },
  { id: "screenshot-excel-example", key: "excel", title: "Формула Excel", description: "Скопируйте формулу с условием во вкладке «Формулы»." }
];

function RecognitionExample({ example }) {
  return (
    <article className="handwriting-showcase feature-example" aria-labelledby={example.id}>
      <h3 id={example.id} className="handwriting-showcase__title">{example.title}</h3>
      <p>{example.description}</p>
      <div className="handwriting-showcase__comparison feature-example__comparison screenshot-example__comparison">
        <FeatureExamplePhoto src={`/seo-examples/${example.key}-source.png`} label="Исходный скриншот" alt={`${example.title} до распознавания`} />
        <FeatureExampleArrow />
        <FeatureExamplePhoto src={`/seo-examples/${example.key}-result.png`} label="Результат в Word2you" alt={`${example.title} после распознавания`} result />
      </div>
    </article>
  );
}

function ScreenshotExample({ example }) {
  return (
    <section className="landing-section" aria-labelledby="single-image-example">
      <div className="landing-section__heading">
        <p className="landing-eyebrow">Реальные примеры</p>
        <h2 id="single-image-example">Как выглядит текст со скриншота</h2>
      </div>
      {recognitionExamples.map((example) => <RecognitionExample key={example.key} example={example} />)}
      <div className="handwriting-showcase feature-example">
        <h3 className="handwriting-showcase__title">Пышные оладьи с яблоком</h3>
        <div className="handwriting-showcase__comparison feature-example__comparison screenshot-example__comparison">
          <FeatureExamplePhoto {...example} />
          <FeatureExampleArrow />
          <FeatureExamplePhoto
            src="/seo-examples/pancakes-result.png"
            result
            label="Оформленный текст в Word2you"
            alt="Результат распознавания рецепта оладий во вкладке «Оформленный»"
          />
        </div>
      </div>
      <div className="handwriting-showcase feature-example">
        <h3 className="handwriting-showcase__title">Шесть правил для подростка</h3>
        <div className="handwriting-showcase__comparison feature-example__comparison screenshot-example__comparison">
          <FeatureExamplePhoto
            src="/seo-examples/rules-screenshot.png"
            label="Исходный скриншот публикации"
            alt="Скриншот публикации с шестью правилами на фоне гор"
          />
          <FeatureExampleArrow />
          <FeatureExamplePhoto
            src="/seo-examples/rules-result.png"
            result
            label="Оформленный текст в Word2you"
            alt="Шесть правил в виде нумерованного списка во вкладке «Оформленный»"
          />
        </div>
      </div>
    </section>
  );
}

export default function SingleImageLanding({ kind }) {
  const { source, heading, intro, upload, example, stepsHeading, steps } = pages[kind];
  const word = kind === "word";

  useEffect(() => { captureAcquisitionContext(source); }, [source]);

  return (
    <main className="landing-page feature-page">
      <FeatureHeader />
      <section className="feature-hero">
        <h1>{heading}</h1>
        <p>{intro}</p>
        <div className="feature-hero__actions">
          <Link className="primary-upload-action feature-upload-action" to="/"><UploadActionIcon />{upload}</Link>
          {example && <a href="#single-image-example">Посмотреть пример</a>}
        </div>
        <p className="feature-note">Можно попробовать без регистрации.</p>
      </section>
      {word ? <WordExample example={example} /> : <ScreenshotExample example={example} />}
      {!word && <section className="landing-section screenshot-guide">
        <div className="landing-section__heading"><h2>Как распознать текст со скриншота онлайн</h2></div>
        <p>Если текст остался только на скриншоте, загрузите изображение в Word2you. Распознавание текста со скриншота подойдёт для сообщений, учебных заданий, инструкций и фрагментов кода.</p>
        <p>Откройте результат, скопируйте текст и вставьте его в Word, письмо или редактор. Для ссылок, программного кода и формул сверяйте символы с исходным снимком.</p>
        <p>Если у вас фото бумажной страницы, перейдите к <Link to="/photo-to-text">распознаванию текста с фото</Link>.</p>
      </section>}
      <FeatureSteps heading={stepsHeading} steps={steps} />
      <section className="landing-final">
        <h2>{word ? "Попробуйте на своём документе" : "Попробуйте на своём скриншоте"}</h2>
        <Link className="primary-upload-action feature-upload-action" to="/"><UploadActionIcon />{upload}</Link>
      </section>
      <PromoRelatedLinks />
      <PageFooter />
    </main>
  );
}
