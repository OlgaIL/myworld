import { useEffect, useRef } from "react";

export default function ImageLightbox({ image, onClose, tools, children }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const pointerStartRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    closeRef.current.focus({ preventScroll: true });

    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, []);

  const closeButton = (
    <button ref={closeRef} type="button" className="handwriting-lightbox__close" aria-label="Закрыть увеличенное изображение" onClick={onClose}>×</button>
  );

  return (
    <dialog
      ref={dialogRef}
      className={`image-lightbox-dialog${tools ? " modal--zoomable" : ""}`}
      aria-label={image.label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        pointerStartRef.current = {
          x: event.clientX,
          y: event.clientY,
          target: event.target
        };
      }}
      onClick={(event) => {
        const start = pointerStartRef.current;
        pointerStartRef.current = null;
        if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return;
        if (start.target.closest("img, button, .modal__toolbar") ||
            event.target.closest("img, button, .modal__toolbar")) return;
        onClose();
      }}
    >
      {tools ? (
        <div className="modal__content">
          <div className="modal__toolbar">
            <div className="modal__tools" role="group" aria-label="Управление изображением">{tools}</div>
            {closeButton}
          </div>
          {children}
        </div>
      ) : (
        <>
          {closeButton}
          <figure className="handwriting-lightbox__content">
            {children ?? <img src={image.src} alt={image.alt} />}
            <figcaption>{image.label}</figcaption>
          </figure>
        </>
      )}
    </dialog>
  );
}
