import { useState } from "react";
import ImageLightbox from "./ImageLightbox";
import "./TableResultExample.css";

const previews = [
  {
    src: "/table-examples/grades-source.png", label: "Исходный снимок",
    alt: "Таблица школьных оценок на исходном снимке", width: 636, height: 902,
    crop: { x: 79, y: 260, width: 481, height: 598 }
  },
  {
    src: "/table-examples/grades-result.png", label: "Результат в Word2you",
    alt: "Распознанные предметы и оценки во вкладке «Таблицы»", width: 960, height: 854,
    crop: { x: 32, y: 141, width: 900, height: 588 }
  }
];

function ExampleImage({ image, loading }) {
  const { crop } = image;
  return (
    <span className="table-result-example__frame" style={{ "--crop-ratio": crop.width / crop.height }}>
      <img src={image.src} alt={image.alt} loading={loading} width={image.width} height={image.height} style={{
        width: `${100 * image.width / crop.width}%`,
        left: `${-100 * crop.x / crop.width}%`,
        top: `${-100 * crop.y / crop.height}%`
      }} />
    </span>
  );
}

export default function TableResultExample() {
  const [lightbox, setLightbox] = useState(null);

  return (
    <article className="table-result-example" aria-labelledby="table-result-example-heading">
      <h2 id="table-result-example-heading">Реальный пример: таблица оценок</h2>
      <p>Word2you перенёс предметы и оценки в таблицу, которую можно скопировать в Word.</p>
      <div className="table-result-example__comparison">
        {previews.map(image => (
          <figure key={image.src}>
            <figcaption>{image.label}</figcaption>
            <button type="button" className="table-result-example__zoom" aria-label={`Увеличить: ${image.label}`} onClick={event => {
              event.currentTarget.focus({ preventScroll: true });
              setLightbox(image);
            }}>
              <ExampleImage image={image} loading="lazy" />
            </button>
          </figure>
        ))}
      </div>
      {lightbox && (
        <ImageLightbox image={lightbox} onClose={() => setLightbox(null)}>
          <ExampleImage image={lightbox} />
        </ImageLightbox>
      )}
    </article>
  );
}
