import { useEffect } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { wakeUpApi } from "./lib/api";

export default function App() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  // Wake the Render free tier so the first API call is fast.
  useEffect(() => {
    wakeUpApi();
  }, []);

  async function handleSignOut() {
    await signOut();
    navigate("/", { replace: true });
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link to="/" className="text-lg font-bold tracking-tight">
            <span className="text-green-700">Menu</span>
            <span className="text-orange-700">QR</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm font-medium">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="rounded-lg px-3 py-2 text-stone-700 hover:bg-stone-100"
                >
                  Dashboard
                </Link>
                <button
                  onClick={handleSignOut}
                  className="rounded-lg px-3 py-2 text-stone-700 hover:bg-stone-100"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3 py-2 text-stone-700 hover:bg-stone-100"
                >
                  Sign in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-lg bg-green-700 px-3 py-2 font-semibold text-white hover:bg-green-800"
                >
                  Create your menu
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="border-t border-stone-200 py-6 text-center text-xs text-stone-400">
        MenuQR — free QR menus for cafes, dhabas and food trucks.
      </footer>
    </div>
  );
}
