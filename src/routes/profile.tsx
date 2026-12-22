import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, LayoutDashboard, ShieldCheck } from "lucide-react";
import { useAuthSession } from "@/features/auth/hooks/useAuthSession";
import { usePremium } from "@/features/premium/hooks/usePremium";
import { ADMIN_PORTAL_URL, useAdminAccess } from "@/features/admin/useAdminAccess";
import { MyPlantsPanel } from "@/features/civanta/MyPlantsPanel";
import { AccountLayout } from "@/features/account/AccountLayout";
export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "My Profile | Global Bioenergy Watch" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ProfilePage,
});
function ProfilePage() {
  const { user, loading } = useAuthSession();
  const access = usePremium();
  const admin = useAdminAccess();
  const name = user?.full_name || user?.email?.split("@")[0] || "Member";
  const avatar = user?.avatar_url;
  return (
    <AccountLayout
      title="My Profile"
      description="Your account, CIVanta plants and Pro access."
      section="profile"
    >
      {loading ? (
        <p role="status" className="account-loading">
          Loading your profile…
        </p>
      ) : user ? (
        <div className="account-profile-grid">
          <section className="account-card" aria-label="Account details">
            <div className="account-identity">
              <div className="account-avatar">
                {typeof avatar === "string" && /^https:\/\//.test(avatar) ? (
                  <img src={avatar} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <span aria-hidden>{name.slice(0, 1).toUpperCase()}</span>
                )}
              </div>
              <div>
                <h2>{name}</h2>
                <p className="account-email">{user.email}</p>
                <span className="account-badge">
                  {access.loading
                    ? "Checking membership…"
                    : access.premium
                      ? "Premium member"
                      : "Member"}
                </span>
              </div>
            </div>
            <dl className="account-details">
              <div>
                <dt>Email address</dt>
                <dd>{user.email}</dd>
              </div>
              {user.created_at && (
                <div>
                  <dt>Member since</dt>
                  <dd>
                    {new Date(user.created_at).toLocaleDateString("en-US", {
                      month: "long",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                  </dd>
                </div>
              )}
            </dl>
          </section>
          <section className="account-card">
            <div className="account-icon">
              <LayoutDashboard size={24} />
            </div>
            <h2>Your CIVanta access</h2>
            <p>
              {access.premium
                ? "Your Pro analysis and report downloads are active."
                : "Manage your plants in CIVanta. Upgrade for advanced comparisons and downloadable reports."}
            </p>
            <Link
              to={access.premium ? "/civanta/calculator" : "/pricing"}
              className="account-action"
            >
              {access.premium ? "Open my plants" : "Go for Pro plan"}
              <ArrowRight size={16} />
            </Link>
          </section>
          {admin && (
            <section className="account-card">
              <div className="account-icon">
                <ShieldCheck size={24} />
              </div>
              <h2>Admin portal</h2>
              <p>You're signed in with an admin account. Manage the site from the admin portal.</p>
              <a href={ADMIN_PORTAL_URL} className="account-action">
                Open admin portal
                <ArrowRight size={16} />
              </a>
            </section>
          )}
        </div>
      ) : (
        <section className="account-card account-empty">
          <h2>Your account, in one place.</h2>
          <p>Sign in to view your profile and saved scenarios.</p>
          <Link to="/auth" className="account-action">
            Sign In
            <ArrowRight size={16} />
          </Link>
        </section>
      )}
      {user && <MyPlantsPanel />}
    </AccountLayout>
  );
}
