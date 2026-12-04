import { processPhoto } from "../services/api.js";

export function processingBalance(user) {
  if (user?.unlimitedAccess || user?.extendedAccessActive) return Infinity;
  return Math.max(0, Math.floor(Number(user?.totalRemaining) || 0));
}

export async function processSavedPhotosInOrder(pages, user, { beforePage, afterPage } = {}) {
  let remaining = processingBalance(user);
  if (user?.processingAllowed === false) return;
  for (const page of pages) {
    if (remaining <= 0) break;
    beforePage?.(page);
    let result;
    try {
      result = await processPhoto(page.filename);
    } catch (error) {
      if (error.response?.data?.error === "USER_RECORD_LIMIT_REACHED") break;
      throw error;
    }
    if (result.status === "processed") remaining--;
    await afterPage?.(page, result);
  }
}
