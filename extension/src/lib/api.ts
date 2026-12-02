// Tiny helpers for calling the Nudi backend from the background worker.
// A token (when given) proves which family member is calling.

import { BACKEND_URL } from "../config";
import { deviceHeaders } from "./device";

/** Standard request headers: JSON, this install's device id, and the family token if there is one. */
async function headers(token?: string): Promise<Record<string, string>> {
  const result: Record<string, string> = { "Content-Type": "application/json", ...(await deviceHeaders()) };
  if (token) result.Authorization = `Bearer ${token}`;
  return result;
}

/** POST a JSON body to the backend and return the raw response (the caller checks the status). */
export async function postJson(path: string, body: unknown, token?: string, signal?: AbortSignal): Promise<Response> {
  return fetch(`${BACKEND_URL}${path}`, { method: "POST", headers: await headers(token), body: JSON.stringify(body), signal });
}

/** POST and read the JSON reply. Throws if the backend says no. */
export async function postForJson<T>(path: string, body: unknown, token?: string): Promise<T> {
  const response = await postJson(path, body, token);
  if (!response.ok) throw new Error(`Backend error ${response.status}`);
  return response.json() as Promise<T>;
}

/** GET and read the JSON reply. Throws if the backend says no. */
export async function getJson<T>(path: string, token?: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${BACKEND_URL}${path}`, { headers: await headers(token), signal });
  if (!response.ok) throw new Error(`Backend error ${response.status}`);
  return response.json() as Promise<T>;
}
