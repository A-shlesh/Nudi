// Store the last known family safety settings separately for each backend.

import type { FamilySafety } from "../types";
import { BACKEND_URL } from "../config";

export const SAFETY_KEY = `nudiFamilySafety:${BACKEND_URL}`;
export const EMPTY_SAFETY: FamilySafety = { blocked_sites: [], spending_limit: null, active_limit: null };

export async function cachedSafety(): Promise<FamilySafety> {
  const stored = await chrome.storage.local.get(SAFETY_KEY).catch(() => ({}));
  return (stored as Record<string, FamilySafety>)[SAFETY_KEY] ?? EMPTY_SAFETY;
}
