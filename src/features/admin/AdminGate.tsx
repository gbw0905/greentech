import { Link, useRouter, useSearch } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { ExternalLink, Loader2, LogOut, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/features/auth/hooks/useAuthSession";
import { GoogleIcon, MicrosoftIcon } from "@/features/auth/components/ProviderIcons";
import { adminPortalHost, mainSiteHost } from "@/features/admin/admin-host";
import "@/features/admin/admin.css";

const adminHost = adminPortalHost(import.meta.env["VITE_ADMIN_PORTAL_URL"]);

/** The public site: its own domain once the admin subdomain is set up, this host until then. */
const SITE_URL = adminHost ? `https://${mainSiteHost(adminHost)}` : "/";

/** Re-checks the session and re-runs the /admin gate after signing in or out. */
function useRefreshGate() {
  const router = useRouter();
  const { refreshSession } = useAuthSession();
  return async () => {
    await refreshSession();
    await router.invalidate();
  };
}

function AdminBrand() {
  return (
    <span className="admin-brand">
      <ShieldCheck size={18} aria-hidden="true" />
      Global Bioenergy Watch <span className="admin-brand-tag">Admin</span>
    </span>
  );
}

function SignOutButton({ className }: { className: string }) {
  const refreshGate = useRefreshGate();
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    try {
      await fetch("/api/auth/sign-out", { method: "POST", credentials: "same-origin" });
      await refreshGate();
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className={className} onClick={signOut} disabled={busy}>
      <LogOut size={16} aria-hidden="true" />
      Sign out
    </button>
  );
}

/** Sign-in screen for the admin portal. Same accounts as the public site; no sign-up. */
export function AdminLogin() {
  const search = useSearch({ strict: false }) as { error?: unknown };
  const refreshGate = useRefreshGate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(typeof search.error === "string" ? search.error : "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      await refreshGate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function oauth(provider: "google" | "azure") {
    setError("");
    try {
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/api/auth/callback?next=%2Fadmin` },
      });
      if (err) throw err;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    }
  }

  return (
    <main className="admin-auth">
      <AdminBrand />
      <section className="auth-card" aria-labelledby="admin-login-title">
        <header className="auth-card-heading">
          <h1 id="admin-login-title">Admin sign in</h1>
          <p>Sign in with an admin account to manage Global Bioenergy Watch.</p>
        </header>

        <div className="auth-social-buttons">
          <button
            type="button"
            onClick={() => oauth("google")}
            disabled={busy}
            className="auth-social-button"
          >
            <GoogleIcon />
            Continue with Google
          </button>
          <button
            type="button"
            onClick={() => oauth("azure")}
            disabled={busy}
            className="auth-social-button"
          >
            <MicrosoftIcon />
            Continue with Microsoft
          </button>
        </div>

        <div className="auth-divider">
          <span>or use email</span>
        </div>

        <form onSubmit={submit} className="auth-form" aria-busy={busy}>
          <div className="auth-field">
            <label htmlFor="admin-email">Email address</label>
            <input
              id="admin-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
          </div>

          {error ? (
            <p className="auth-message auth-error" role="alert">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={busy} className="auth-submit">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
      <a href={SITE_URL} className="admin-auth-link">
        Back to the public site
      </a>
    </main>
  );
}

/** Shown to signed-in accounts that are not on the ADMIN_EMAILS list. */
export function AdminNoAccess({ email }: { email: string | null }) {
  return (
    <main className="admin-auth">
      <AdminBrand />
      <section className="auth-card" aria-labelledby="admin-no-access-title">
        <header className="auth-card-heading">
          <h1 id="admin-no-access-title">No admin access</h1>
          <p>
            {email ? (
              <>
                <strong>{email}</strong> is not an admin account.
              </>
            ) : (
              "This account is not an admin account."
            )}{" "}
            Sign out and sign in with an admin account.
          </p>
        </header>
        <SignOutButton className="auth-submit admin-auth-full" />
      </section>
      <a href={SITE_URL} className="admin-auth-link">
        Back to the public site
      </a>
    </main>
  );
}

/** Portal frame for admins: top bar with navigation and sign out, no public site chrome. */
export function AdminShell({ email, children }: { email: string | null; children: ReactNode }) {
  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <Link to="/admin" className="admin-topbar-home">
          <AdminBrand />
        </Link>
        <nav className="admin-topbar-nav" aria-label="Admin">
          <Link to="/admin" activeOptions={{ exact: true }}>
            Home
          </Link>
          <Link to="/admin/users">Users &amp; Pro</Link>
          <Link to="/admin/civanta-audit">CIVanta audit</Link>
        </nav>
        <div className="admin-topbar-user">
          {email ? <span className="admin-topbar-email">{email}</span> : null}
          <a href={SITE_URL} className="admin-topbar-link">
            View site
            <ExternalLink size={14} aria-hidden="true" />
          </a>
          <SignOutButton className="admin-topbar-link" />
        </div>
      </header>
      {children}
    </div>
  );
}
