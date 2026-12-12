import { useEffect } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { wakeUpApi } from "./lib/api";

export default function App() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Wake the Render free tier so the first API call is fast.
  useEffect(() => {
    wakeUpApi();
  }, []);

  // After email confirmation Supabase returns the owner to the site with an
  // access token in the URL (hash for the implicit flow, ?code= for PKCE).
  // Once the session is established, take them straight to the dashboard
  // instead of leaving them on whichever page the link landed on — and
  // drop the tokens from the URL. This only runs when the callback params
  // are present, so normal browsing is unaffected. (The session is already
  // read by the time `user` is set, so navigating away is safe.)
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(location.search);
    if (location.hash.includes("access_token") || params.has("code")) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, location, navigate]);

  async function handleSignOut() {
    await signOut();
    navigate("/", { replace: true });
  }

  // The public menu has its own "Menu powered by MenuQR" credit, so the
  // app footer would repeat it — hide it on /r/* routes. The kitchen
  // board is a full-screen display, so it hides the footer too.
  const isPublicMenu =
    location.pathname.startsWith("/r/") || location.pathname === "/kitchen";

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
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
      {isPublicMenu ? null : (
        <footer className="border-t border-stone-200 py-6 text-center text-xs text-stone-400">
          MenuQR — free QR menus for cafes, dhabas and food trucks.
        </footer>
      )}
    </div>
  );
}
