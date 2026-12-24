const OFFER_SEEN_KEY = "word2you_install_offer_seen";
const unavailable = { platform: "", showOffer: false };
const browser = typeof window === "undefined" ? null : window;
const standalone = browser?.matchMedia("(display-mode: standalone)");
const listeners = new Set();
let installPrompt = null;
let installed = false;
let offerSeen = false;

function getPlatform() {
  if (!browser || installed || standalone.matches || browser.navigator.standalone) return "";
  const { userAgent, platform, maxTouchPoints } = browser.navigator;
  if (/iPhone|iPad|iPod/i.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return "";
}

let snapshot = { ...unavailable, platform: getPlatform() };

function publish(platform, showOffer) {
  if (snapshot.platform === platform && snapshot.showOffer === showOffer) return;
  snapshot = { platform, showOffer };
  for (const listener of listeners) listener();
}

export function subscribeToInstallation(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getInstallationState = () => snapshot;
export const getServerInstallationState = () => unavailable;

export function dismissInstallationOffer() {
  publish(getPlatform(), false);
}

export function suggestInstallationAfterRecognition(result) {
  if (result?.status !== "processed") return;
  const platform = getPlatform();
  if (!platform || offerSeen) return;
  offerSeen = true;
  try {
    if (browser.localStorage.getItem(OFFER_SEEN_KEY)) return;
    browser.localStorage.setItem(OFFER_SEEN_KEY, "1");
  } catch {
    // Keep the offer one-time for this page when browser storage is unavailable.
  }
  publish(platform, true);
}

function markInstalled() {
  installed = true;
  installPrompt = null;
  dismissInstallationOffer();
}

export async function promptAppInstallation() {
  const prompt = installPrompt;
  if (!prompt) return false;
  installPrompt = null;
  try {
    const choice = await prompt.prompt();
    if (choice?.outcome === "accepted") markInstalled();
    return true;
  } catch {
    return false;
  }
}

if (browser) {
  // Capture Chrome's prompt even if the visitor first opens another route.
  browser.addEventListener("beforeinstallprompt", event => {
    if (getPlatform() !== "android") return;
    event.preventDefault();
    installPrompt = event;
  });
  browser.addEventListener("appinstalled", markInstalled);
  standalone.addEventListener("change", dismissInstallationOffer);
  browser.addEventListener("storage", event => {
    if (event.key === OFFER_SEEN_KEY && event.newValue) dismissInstallationOffer();
  });
}
