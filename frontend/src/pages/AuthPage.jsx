import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { ErrorBox, Field, inputClass, PrimaryButton } from "../components/ui";

export default function AuthPage({ mode }) {
  const isSignup = mode === "signup";
  const { signIn, signUp, configured } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (isSignup) {
        const data = await signUp(email.trim(), password);
        // If email confirmation is on, there is no session yet — the owner
        // must confirm from their inbox before signing in.
        if (data?.session) {
          navigate("/dashboard", { replace: true });
        } else {
          setNotice(
            "Account created. Check your email for the confirmation link, then sign in.",
          );
        }
      } else {
        await signIn(email.trim(), password);
        navigate("/dashboard", { replace: true });
      }
    } catch (e) {
      setError(e.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold">
        {isSignup ? "Create your account" : "Sign in"}
      </h1>
      <p className="mt-1 text-sm text-stone-600">
        {isSignup
          ? "One account, one restaurant. Free forever."
          : "Welcome back to your restaurant dashboard."}
      </p>

      {!configured ? (
        <div className="mt-6">
          <ErrorBox message="Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env (see frontend/.env.example)." />
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Email">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              placeholder="you@yourrestaurant.in"
              autoComplete="email"
            />
          </Field>
          <Field label="Password" hint={isSignup ? "At least 6 characters." : undefined}>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              placeholder="••••••••"
              autoComplete={isSignup ? "new-password" : "current-password"}
            />
          </Field>
          <ErrorBox message={error} />
          {notice ? (
            <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
              {notice}
            </div>
          ) : null}
          <PrimaryButton type="submit" disabled={busy} className="w-full">
            {busy
              ? "Please wait…"
              : isSignup
                ? "Create account"
                : "Sign in"}
          </PrimaryButton>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-stone-600">
        {isSignup ? (
          <>
            Already have an account?{" "}
            <Link to="/login" className="font-semibold text-green-700">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New to MenuQR?{" "}
            <Link to="/signup" className="font-semibold text-green-700">
              Create an account
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
