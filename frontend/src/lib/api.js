import { supabase } from "./supabase";

export const API_BASE =
  import.meta.env.VITE_API_URL || "http://localhost:8000";

// Fire-and-forget wake-up for the Render free tier, which sleeps after
// inactivity. Called once when the app mounts; failures are ignored.
export function wakeUpApi() {
  fetch(`${API_BASE}/health`).catch(() => {});
}

async function authToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function api(path, { method = "GET", body, auth = false } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = await authToken();
    if (!token) throw new Error("You are signed out — please sign in again.");
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const detail = data?.detail || `Request failed (${res.status})`;
    const message = typeof detail === "string" ? detail : JSON.stringify(detail);
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }
  return data;
}

export const apiGet = (path, opts) => api(path, { ...opts, method: "GET" });
export const apiPost = (path, body, opts) =>
  api(path, { ...opts, method: "POST", body });
export const apiPut = (path, body, opts) =>
  api(path, { ...opts, method: "PUT", body });
export const apiPatch = (path, body, opts) =>
  api(path, { ...opts, method: "PATCH", body });
export const apiDelete = (path, opts) =>
  api(path, { ...opts, method: "DELETE" });
