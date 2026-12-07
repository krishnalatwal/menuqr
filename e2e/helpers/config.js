/** Shared runtime config for the MenuQR e2e suite. */
const baseURL =
  process.env.PLAYWRIGHT_BASE_URL ||
  "https://menuqr-krishnalatwalofficial-3604s-projects.vercel.app";

const apiURL =
  process.env.MENUQR_API_URL || "https://menuqr-gs0r.onrender.com";

/** Unique, URL-safe suffix for this run (emails, slugs, names). */
function uniqueId() {
  return `${Date.now().toString(36)}${Math.floor(
    Math.random() * 1e6,
  ).toString(36)}`;
}

/**
 * Proxy for the browser, taken from the environment (HTTPS_PROXY).
 * On this VM, egress goes through an authenticating proxy that also
 * intercepts TLS, so the browser needs the proxy settings explicitly —
 * Chromium does not pick them up from the environment on its own.
 * On a normal machine (no proxy env vars) this returns undefined and
 * the browser connects directly. Credentials are never stored here;
 * they come from the environment at run time.
 */
function proxyFromEnv() {
  const raw = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    const proxy = { server: `${u.protocol}//${u.host}` };
    if (u.username) proxy.username = decodeURIComponent(u.username);
    if (u.password) proxy.password = decodeURIComponent(u.password);
    const noProxy = process.env.NO_PROXY || process.env.no_proxy;
    if (noProxy) proxy.bypass = noProxy;
    return proxy;
  } catch {
    return undefined;
  }
}

module.exports = { baseURL, apiURL, uniqueId, proxyFromEnv };
