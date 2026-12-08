import { useState } from "react";
import ImageLightbox from "./ImageLightbox";

export default function FeatureExamplePhoto({ src, alt, label, width, height, zoomLabel = label }) {
  const [open, setOpen] = useState(false);

  return (
    <figure className="handwriting-showcase__stage feature-example-photo">
      <figcaption>{label}</figcaption>
      <button
        type="button"
        className="handwriting-showcase__media"
        aria-label={`Увеличить изображение «${zoomLabel}»`}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen(true);
        }}
      >
        <img src={src} alt={alt} loading="lazy" width={width} height={height} />
        <span className="handwriting-showcase__zoom">Увеличить</span>
      </button>
      {open && <ImageLightbox image={{ src, alt, label: zoomLabel }} onClose={() => setOpen(false)} />}
    </figure>
  );
}
