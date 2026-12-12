import { createContext, useContext, useEffect, useState } from "react";
import { supabase, supabaseConfigured } from "./supabase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const configured = supabaseConfigured();

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => setUser(session?.user ?? null),
    );
    return () => listener.subscription.unsubscribe();
  }, []);

  async function signUp(email, password) {
    if (!supabase) throw new Error("Supabase is not configured yet.");
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // After clicking the confirmation link the owner lands straight on
        // the dashboard instead of having to sign in again. This URL must
        // be allow-listed in Supabase → Authentication → URL Configuration
        // → Redirect URLs.
        emailRedirectTo: `${window.location.origin}/dashboard`,
      },
    });
    if (error) throw error;
    return data;
  }

  async function resendConfirmation(email) {
    if (!supabase) throw new Error("Supabase is not configured yet.");
    const { error } = await supabase.auth.resend({ type: "signup", email });
    if (error) throw error;
  }

  async function signIn(email, password) {
    if (!supabase) throw new Error("Supabase is not configured yet.");
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    return data;
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        configured,
        signUp,
        signIn,
        signOut,
        resendConfirmation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
