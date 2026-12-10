import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  captureAcquisitionContext,
  getAcquisitionContext
} from "../src/services/analytics.js";
import {
  getCrossDeviceBlockViewParams,
  getCrossDeviceCtaParams,
  getHandwritingLandingCtaParams,
  getHandwritingLandingViewParams,
  trackCrossDeviceBlockView,
  trackCrossDeviceCtaClick,
  trackHandwritingLandingCta,
  trackHandwritingLandingView
} from "../src/utils/handwritingLandingAnalytics.js";

const landingSource = readFileSync(new URL("../src/pages/HandwritingToTextLanding.jsx", import.meta.url), "utf8");
const mainSource = readFileSync(new URL("../src/AppShell.jsx", import.meta.url), "utf8");
const photoLandingSource = readFileSync(new URL("../src/pages/PhotoToTextLanding.jsx", import.meta.url), "utf8");
const styles = ["../src/index.css", "../src/pages/PublicScreen.css"]
  .map(file => readFileSync(new URL(file, import.meta.url), "utf8")).join("\n");
const compactLandingSource = landingSource.replace(/\s+/g, " ");

function createStorage() {
  const values = new Map();

  return {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key)
  };
}

test("connects the handwriting route and keeps the photo-to-text landing available", () => {
  assert.match(mainSource, /Route path="\/handwriting-to-text" element=\{<HandwritingToTextLanding \/>\}/);
  assert.match(mainSource, /Route path="\/photo-to-text" element=\{<PhotoToTextLanding \/>\}/);
  assert.match(photoLandingSource, /to="\/handwriting-to-text"/);
});

test("has one H1, the correct allowance and product-style upload CTAs without a 30-treatment claim", () => {
  assert.equal((landingSource.match(/<h1>/g) || []).length, 1);
  assert.match(landingSource, /guestAllowanceText\(guestDocumentLimit\)/);
  assert.match(landingSource, /usePublicLimits\(\)/);
  assert.doesNotMatch(landingSource, /30\s*(бесплатных\s*)?обработ/iu);
  assert.equal((landingSource.match(/to="\/"/g) || []).length >= 2, true);
  assert.match(landingSource, /handleCtaClick\("hero"\)/);
  assert.match(landingSource, /handleCtaClick\("final"\)/);
  assert.equal((landingSource.match(/handwriting-upload-cta/g) || []).length >= 3, true);
  assert.doesNotMatch(landingSource, /редактир/iu);
});

test("builds view and CTA analytics events with the requested parameters", () => {
  const calls = [];
  const track = (goal, params) => calls.push({ goal, params });

  trackHandwritingLandingView({ search: "?intent=notebooks", track });
  trackHandwritingLandingCta({ search: "?intent=notes", placement: "final", track });

  assert.deepEqual(calls, [
    {
      goal: "handwriting_landing_view",
      params: {
        landing: "handwriting_to_text",
        intent: "notebooks",
        path: "/handwriting-to-text"
      }
    },
    {
      goal: "handwriting_landing_cta_click",
      params: {
        landing: "handwriting_to_text",
        intent: "notes",
        placement: "final",
        destination: "/"
      }
    }
  ]);
  assert.equal(getHandwritingLandingViewParams("").intent, "handwriting");
  assert.equal(getHandwritingLandingCtaParams({ placement: "hero" }).destination, "/");
});

test("preserves acquisition context and saves the landing intent before the upload route", () => {
  const originalWindow = globalThis.window;
  const localStorage = createStorage();
  globalThis.window = {
    location: {
      pathname: "/handwriting-to-text",
      search: "?utm_source=yandex&utm_campaign=handwriting&yclid=123&intent=notes"
    },
    localStorage
  };

  try {
    const captured = captureAcquisitionContext("handwriting");
    assert.equal(captured.utm_source, "yandex");
    assert.equal(captured.utm_campaign, "handwriting");
    assert.equal(captured.yclid, "123");
    assert.equal(captured.intent, "notes");
    assert.equal(captured.landing_path, "/handwriting-to-text?utm_source=yandex&utm_campaign=handwriting&yclid=123&intent=notes");

    globalThis.window.location = { pathname: "/", search: "" };
    assert.deepEqual(getAcquisitionContext(), captured);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("uses all three real photo-to-result examples instead of the placeholder", () => {
  const exampleFiles = [
    "marketplace-plan-photo.png",
    "marketplace-plan-result.png",
    "promotion-photo.png",
    "promotion-result.png",
    "logistics-photo.png",
    "logistics-result.png"
  ];

  assert.match(landingSource, /Реальные примеры/);
  assert.doesNotMatch(landingSource, /Нейтральный пример/);

  exampleFiles.forEach((fileName) => {
    assert.match(landingSource, new RegExp(fileName));
    assert.equal(existsSync(new URL(`../public/handwriting-examples/${fileName}`, import.meta.url)), true);
  });
});

test("tracks the verified cross-device block and CTA with device context", () => {
  const calls = [];
  const track = (goal, params) => calls.push({ goal, params });

  trackCrossDeviceBlockView({ deviceType: "mobile", track });
  trackCrossDeviceCtaClick({ deviceType: "desktop", track });

  assert.deepEqual(calls, [
    {
      goal: "cross_device_block_view",
      params: {
        landing: "handwriting-to-text",
        placement: "cross_device_block",
        device_type: "mobile"
      }
    },
    {
      goal: "cross_device_cta_click",
      params: {
        landing: "handwriting-to-text",
        placement: "cross_device_block",
        device_type: "desktop",
        destination: "/"
      }
    }
  ]);
  assert.equal(getCrossDeviceBlockViewParams("tablet").device_type, "tablet");
  assert.deepEqual(getCrossDeviceBlockViewParams("tablet"), {
    landing: "handwriting-to-text",
    placement: "cross_device_block",
    device_type: "tablet"
  });
  assert.deepEqual(getCrossDeviceCtaParams(), {
    landing: "handwriting-to-text",
    placement: "cross_device_block",
    device_type: "desktop",
    destination: "/"
  });
  assert.match(landingSource, /if \(crossDeviceViewTracked\.current\)/);
  assert.match(landingSource, /crossDeviceViewTracked\.current = true/);
  assert.match(landingSource, /observer\.disconnect\(\)/);
});

test("places the cross-device benefit directly after the hero with the approved meaning", () => {
  const heroPosition = landingSource.indexOf('<section className="landing-hero">');
  const crossDevicePosition = landingSource.indexOf('<section className="handwriting-cross-device"');
  const examplesPosition = landingSource.indexOf('<section className="landing-section handwriting-example-section"');

  assert.equal(heroPosition >= 0, true);
  assert.equal(crossDevicePosition > heroPosition, true);
  assert.equal(crossDevicePosition < examplesPosition, true);
  assert.match(compactLandingSource, /Работайте с текстом там, где удобно/);
  assert.match(compactLandingSource, /Сфотографируйте на телефоне — продолжите на компьютере/);
  assert.match(compactLandingSource, /Снимите конспект или заметку на телефоне, сохраните результат в аккаунте и откройте готовый текст на компьютере\./);
  assert.match(compactLandingSource, /Исходное фото, распознанный текст и улучшенная версия останутся в одном архиве\./);
  assert.match(compactLandingSource, /И наоборот — начать можно на компьютере, а вернуться к записи с телефона\./);
  assert.match(compactLandingSource, /Телефон[\s\S]*Один аккаунт[\s\S]*Компьютер/);
});

test("keeps the cross-device section within the mobile viewport", () => {
  assert.match(styles, /\.landing-page\s*\{[\s\S]*overflow-x: hidden;/);
  assert.match(styles, /\.handwriting-cross-device\s*\{[\s\S]*width: min\(1120px, calc\(100% - 48px\)\);[\s\S]*min-width: 0;/);
  assert.match(styles, /@media \(max-width: 720px\)[\s\S]*\.handwriting-cross-device,[\s\S]*width: calc\(100% - 32px\);/);
  assert.match(styles, /@media \(max-width: 720px\)[\s\S]*\.handwriting-cross-device__flow\s*\{[\s\S]*grid-template-columns: 1fr;/);
});

test("shows a readable carousel with equal media canvases, tags and a light scanner", () => {
  assert.match(landingSource, /aria-roledescription="карусель"/);
  assert.match(landingSource, /aria-label="Предыдущий пример"/);
  assert.match(landingSource, /aria-label="Следующий пример"/);
  assert.match(landingSource, /handwriting-example-tags/);
  assert.match(landingSource, /Нажмите на изображение, чтобы увеличить/);
  assert.match(styles, /\.handwriting-showcase__media\s*\{[\s\S]*height: clamp\(400px, 44vw, 520px\)/);
  assert.match(styles, /\.handwriting-showcase__media img\s*\{[\s\S]*width: calc\(100% - 32px\);[\s\S]*height: calc\(100% - 32px\);[\s\S]*object-fit: contain;/);
  assert.match(styles, /\.handwriting-scan-line,[\s\S]*height: 54px;[\s\S]*rgba\(255, 255, 255, 0\.94\)/);
  assert.match(styles, /\.handwriting-showcase__comparison\s*\{[\s\S]*grid-template-columns: 1fr;/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
});

test("keeps landing headings full-width and aligns responsive example controls and arrows", () => {
  assert.match(landingSource, /href="#cases">Для каких задач<\/a>/);
  assert.doesNotMatch(landingSource, /href="#cases">Для чего<\/a>/);
  assert.match(landingSource, /M12 5v13M7 14l5 5 5-5/);
  assert.match(landingSource, /handwriting-nowrap">к себе в документ<\/span>/);
  assert.match(landingSource, /handwriting-showcase__eyebrow">Реальный пример<\/span>[\s\S]*handwriting-carousel-controls/);
  assert.match(styles, /\.handwriting-landing \.landing-section__heading\s*\{[\s\S]*width: 100%;[\s\S]*max-width: none;/);
  assert.match(styles, /\.handwriting-showcase__connector\s*\{[\s\S]*display: flex;[\s\S]*height: 64px;/);
});
