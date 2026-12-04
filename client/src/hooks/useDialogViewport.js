import { useEffect } from "react";

export default function useDialogViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;

    const style = document.documentElement.style;
    const properties = ["--dialog-width", "--dialog-height", "--dialog-top", "--dialog-left"];
    let frame;

    function update() {
      frame = undefined;
      if (viewport.width <= 0 || viewport.height <= 0) return;

      // The on-screen keyboard can shrink and pan the visual viewport independently of CSS viewport units.
      const values = [
        viewport.width,
        viewport.height,
        Math.max(0, Math.min(viewport.offsetTop, window.innerHeight - viewport.height)),
        Math.max(0, Math.min(viewport.offsetLeft, window.innerWidth - viewport.width))
      ];
      properties.forEach((property, index) => style.setProperty(property, `${values[index]}px`));
    }

    function scheduleUpdate() {
      frame ??= window.requestAnimationFrame(update);
    }

    update();
    viewport.addEventListener("resize", scheduleUpdate);
    viewport.addEventListener("scroll", scheduleUpdate);
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      viewport.removeEventListener("resize", scheduleUpdate);
      viewport.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      properties.forEach((property) => style.removeProperty(property));
    };
  }, []);
}
