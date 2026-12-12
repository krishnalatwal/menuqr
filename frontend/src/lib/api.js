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

export async function api(
  path,
  { method = "GET", body, auth = false, token } = {}
) {
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  } else if (auth) {
    const sessionToken = await authToken();
    if (!sessionToken)
      throw new Error("You are signed out — please sign in again.");
    headers.Authorization = `Bearer ${sessionToken}`;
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

// ---------------------------------------------------------------- Phase 3

// Outlet scoping: append ?restaurant_id= when the dashboard has an outlet
// selected. Without it the backend uses the owner's first outlet.
export function withOutlet(path, restaurantId) {
  if (!restaurantId) return path;
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}restaurant_id=${encodeURIComponent(restaurantId)}`;
}

// Kitchen-staff sessions live in sessionStorage (not localStorage) so a
// kitchen tablet signs out when its tab closes. This is separate from the
// owner's Supabase session — staff never get an owner token.
const STAFF_SESSION_KEY = "menuqr-staff-session";

export function getStaffSession() {
  try {
    const raw = sessionStorage.getItem(STAFF_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStaffSession(session) {
  try {
    sessionStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(session));
  } catch {
    /* storage unavailable — the board just won't survive a reload */
  }
}

export function clearStaffSession() {
  try {
    sessionStorage.removeItem(STAFF_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

// Same request/response handling as api(), but with the staff token.
export async function staffApi(path, { method = "GET", body } = {}) {
  const session = getStaffSession();
  return api(path, { method, body, token: session?.token });
}
