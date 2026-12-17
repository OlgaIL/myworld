import { useState } from "react";
import ImageLightbox from "./ImageLightbox";
import { promoResultImage } from "../utils/promoResultImage";

export default function FeatureExamplePhoto({ src, alt, label, width, height, zoomLabel = label, result = false }) {
  const [open, setOpen] = useState(false);
  const imageSrc = result ? promoResultImage(src) : src;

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
        <img src={imageSrc} alt={alt} loading="lazy" width={width} height={height} />
        <span className="handwriting-showcase__zoom">Увеличить</span>
      </button>
      {open && <ImageLightbox image={{ src: imageSrc, alt, label: zoomLabel }} onClose={() => setOpen(false)} />}
    </figure>
  );
}
