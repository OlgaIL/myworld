import { TABLE_TRIAL_LIMIT } from "../../shared/tableLimits.mjs";

export const TABLE_ATTEMPT_LIMIT = 3;

export function getTableAccess(user) {
  const packageAvailable = Number(user?.processing_quota) > Number(user?.processing_used)
    || Number(user?.gift_processing_quota) > Number(user?.gift_processing_used);
  const trialUsed = Math.max(Number(user?.table_trial_successes || 0), user?.table_trial_used_at ? 1 : 0);
  const trialRemaining = Math.max(0, TABLE_TRIAL_LIMIT - trialUsed);
  return { packageAvailable, trialUsed, trialRemaining, allowed: packageAvailable || trialRemaining > 0 };
}
