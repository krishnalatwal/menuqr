import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import {
  ErrorBox,
  Field,
  GhostButton,
  inputClass,
  PrimaryButton,
} from "../components/ui";

const BRAND_POINTS = [
  "Build your menu in minutes",
  "One QR code for every table",
  "Change prices live — no reprinting",
];

// Fixed decorative QR-style mark for the brand panel.
const QR_CELLS = [
  1, 1, 1, 0, 1, 0, 1,
  1, 0, 1, 0, 0, 1, 1,
  1, 1, 1, 1, 0, 1, 0,
  0, 0, 1, 0, 1, 0, 1,
  1, 0, 1, 1, 1, 0, 0,
  0, 1, 0, 1, 0, 1, 1,
  1, 1, 0, 0, 1, 1, 1,
];

function QrMark() {
  return (
    <div
      aria-hidden="true"
      className="grid w-24 grid-cols-7 gap-[3px] opacity-70"
    >
      {QR_CELLS.map((filled, i) => (
        <span
          key={i}
          className={`aspect-square rounded-[2px] ${
            filled ? "bg-white" : "bg-white/15"
          }`}
        />
      ))}
    </div>
  );
}

function EyeIcon({ off }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
      {off ? <path d="M3 3l18 18" /> : null}
    </svg>
  );
}

function MailIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-7 w-7"
      aria-hidden="true"
    >
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m2 7 10 6L22 7" />
    </svg>
  );
}

function BrandPanel() {
  return (
    <div className="flex flex-col justify-between gap-10 rounded-2xl bg-green-800 p-6 text-white sm:p-10 lg:rounded-r-none">
      <div>
        <p className="text-lg font-bold tracking-tight">
          <span className="text-green-200">Menu</span>
          <span className="text-orange-300">QR</span>
        </p>
        <h2 className="mt-8 max-w-xs text-3xl leading-tight font-bold">
          Your menu, one QR away.
        </h2>
        <p className="mt-3 max-w-xs text-sm leading-relaxed text-green-100">
          Put your menu on every table. Customers scan, browse and order —
          you update prices whenever you like.
        </p>
        <ul className="mt-8 space-y-3">
          {BRAND_POINTS.map((point) => (
            <li key={point} className="flex items-start gap-2.5 text-sm">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold">
                ✓
              </span>
              {point}
            </li>
          ))}
        </ul>
      </div>
      <div className="hidden items-end justify-between lg:flex">
        <p className="max-w-[180px] text-xs leading-relaxed text-green-200">
          Free forever. No card, no watermark, no monthly fee.
        </p>
        <QrMark />
      </div>
    </div>
  );
}

export default function AuthPage({ mode }) {
  const isSignup = mode === "signup";
  const { user, loading, signIn, signUp, resendConfirmation, configured } =
    useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);

  // Already signed in (or the session just landed, e.g. after clicking the
  // email confirmation link) — go straight to the dashboard.
  useEffect(() => {
    if (!loading && user) navigate("/dashboard", { replace: true });
  }, [user, loading, navigate]);

  // Resend cooldown countdown.
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setResent(false);
    setBusy(true);
    try {
      if (isSignup) {
        const data = await signUp(email.trim(), password);
        // If email confirmation is off, there is a session right away.
        if (data?.session) {
          navigate("/dashboard", { replace: true });
        } else {
          // Confirmation is on: the link in the inbox points at
          // /dashboard, so clicking it lands the owner there directly.
          setSentTo(email.trim());
          setResendIn(60);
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

  async function resend() {
    if (resendIn > 0) return;
    setError("");
    setResent(false);
    try {
      await resendConfirmation(sentTo);
      setResent(true);
      setResendIn(60);
    } catch (e) {
      setError(e.message || "Could not resend the email. Please try again.");
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-5xl items-center justify-center px-4 py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-stone-300 border-t-green-700" />
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-4 px-4 py-8 sm:py-12 lg:grid-cols-[1.05fr_1fr] lg:gap-0">
      <BrandPanel />

      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8 lg:rounded-l-none lg:border-l-0">
        {sentTo ? (
          <div className="py-2 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-green-800">
              <MailIcon />
            </div>
            <h1 className="mt-5 text-2xl font-bold">Check your inbox</h1>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              We sent a confirmation link to{" "}
              <strong className="text-stone-800">{sentTo}</strong>. Click it
              and you&rsquo;ll land straight on your dashboard — no need to
              sign in again.
            </p>
            <p className="mt-3 text-xs text-stone-500">
              Didn&rsquo;t get it? Check spam, then wait a minute and resend.
            </p>
            {resent ? (
              <div className="mt-5 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
                Confirmation email sent again.
              </div>
            ) : null}
            <ErrorBox message={error} />
            <div className="mt-6 space-y-3">
              <GhostButton
                type="button"
                onClick={resend}
                disabled={resendIn > 0}
                className="w-full py-2.5"
              >
                {resendIn > 0
                  ? `Resend email in ${resendIn}s`
                  : "Resend confirmation email"}
              </GhostButton>
              <button
                type="button"
                onClick={() => {
                  setSentTo("");
                  setError("");
                }}
                className="w-full text-sm font-medium text-stone-600 hover:text-stone-900"
              >
                Used the wrong email? Go back
              </button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold">
              {isSignup ? "Create your account" : "Welcome back"}
            </h1>
            <p className="mt-1 text-sm text-stone-600">
              {isSignup
                ? "One account, one restaurant. Free forever."
                : "Sign in to your restaurant dashboard."}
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
                <Field
                  label="Password"
                  hint={isSignup ? "At least 6 characters." : undefined}
                >
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`${inputClass} pr-11`}
                      placeholder="••••••••"
                      autoComplete={
                        isSignup ? "new-password" : "current-password"
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-800"
                    >
                      <EyeIcon off={showPassword} />
                    </button>
                  </div>
                </Field>
                <ErrorBox message={error} />
                <PrimaryButton
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 text-base"
                >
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
                  <Link
                    to="/login"
                    className="font-semibold text-green-700 hover:underline"
                  >
                    Sign in
                  </Link>
                </>
              ) : (
                <>
                  New to MenuQR?{" "}
                  <Link
                    to="/signup"
                    className="font-semibold text-green-700 hover:underline"
                  >
                    Create an account
                  </Link>
                </>
              )}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
