import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// The client is created lazily-safe: if the env vars are missing (e.g. the
// project has not been configured yet), auth calls will fail with a clear
// message instead of crashing the page load.
export const supabase = url && anonKey ? createClient(url, anonKey) : null;

export function supabaseConfigured() {
  return supabase !== null;
}
