// Shared safety defaults and the offline cache for this backend's current pairing.

import { BACKEND_URL } from "../config";
import type { SafetySettings } from "../types";

export const SAFETY_KEY = `nudiSafety:${BACKEND_URL}`;
export const DEFAULT_SAFETY: SafetySettings = {
  blocked_sites: [],
  spending_limit: null,
  suggested_limit: null,
  first_time_check: true,
};

export interface SafetyCache {
  familyId: string;
  checkedAt: number;
  settings: SafetySettings;
}

/** The last safety settings saved in this browser (used before the backend answers). */
export async function cachedSafety(): Promise<SafetyCache | undefined> {
  const data = await chrome.storage.local.get(SAFETY_KEY);
  return data[SAFETY_KEY] as SafetyCache | undefined;
}
