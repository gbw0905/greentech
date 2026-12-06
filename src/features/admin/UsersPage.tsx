import { Fragment, useMemo, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import {
  calculatorUse,
  filterUsers,
  formatDate,
  hasPro,
  sortUsers,
  timeAgo,
  usesCalculator,
  type AdminUserRow,
  type UserFilter,
} from "@/features/admin/users-contracts";
import {
  EmailUserButton,
  GrantProForm,
  ProBadge,
  RevokeProButton,
} from "@/features/admin/ProAccess";
import { useFlash } from "@/features/admin/useFlash";
import { AdminDialog } from "@/features/admin/AdminDialog";

const FILTERS: { value: UserFilter; label: string }[] = [
  { value: "leads", label: "Using calculator, no Pro" },
  { value: "pro", label: "Pro" },
  { value: "all", label: "All" },
];

const EMPTY_MESSAGE: Record<UserFilter, string> = {
  leads: "Nobody is using the calculator without Pro right now.",
  pro: "No one has Pro yet.",
  all: "No users yet.",
};

export function UsersPage({ users }: { users: AdminUserRow[] }) {
  const router = useRouter();
  const flash = useFlash();
  // Leads first: calculator users without Pro are who this page is mostly for.
  const [filter, setFilter] = useState<UserFilter>("leads");
  const [query, setQuery] = useState("");
  const [granting, setGranting] = useState<string | null>(null);
  const [grantByEmail, setGrantByEmail] = useState(false);

  const sorted = useMemo(() => sortUsers(users), [users]);
  const shown = useMemo(() => filterUsers(sorted, filter, query), [sorted, filter, query]);
  const accounts = users.filter((user) => user.id);
  const counts = {
    all: users.length,
    pro: users.filter(hasPro).length,
    leads: filterUsers(users, "leads", "").length,
  };

  async function done(message: string) {
    setGranting(null);
    setGrantByEmail(false);
    await router.invalidate();
    flash.show(message);
  }

  return (
    <main className="admin-page">
      <header className="admin-heading admin-heading-row">
        <div>
          <span className="admin-eyebrow">Admin</span>
          <h1>Users &amp; Pro access</h1>
          <p>See who is using the calculator and grant or revoke Pro.</p>
        </div>
        <button
          type="button"
          className="admin-button secondary"
          aria-haspopup="dialog"
          onClick={() => setGrantByEmail(true)}
        >
          <Plus size={16} aria-hidden="true" />
          Grant Pro by email
        </button>
      </header>

      <AdminDialog
        open={grantByEmail}
        title="Grant Pro by email"
        description="Works for people who haven't signed up yet: Pro turns on when they sign in with this email."
        onClose={() => setGrantByEmail(false)}
      >
        <GrantProForm askEmail onDone={done} onCancel={() => setGrantByEmail(false)} />
      </AdminDialog>

      {flash.banner}

      <div className="admin-stat-row">
        <div className="admin-stat">
          <strong>{accounts.length}</strong>
          <span>accounts</span>
        </div>
        <div className="admin-stat">
          <strong>{accounts.filter(usesCalculator).length}</strong>
          <span>use the calculator</span>
        </div>
        <div className="admin-stat">
          <strong>{counts.pro}</strong>
          <span>have Pro</span>
        </div>
        <div className="admin-stat highlight">
          <strong>{counts.leads}</strong>
          <span>using calculator, no Pro</span>
        </div>
      </div>

      <section className="admin-card">
        <div className="admin-card-heading admin-users-toolbar">
          <div className="admin-segmented" role="group" aria-label="Filter users">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={filter === option.value}
                onClick={() => setFilter(option.value)}
              >
                {option.label} <span>{counts[option.value]}</span>
              </button>
            ))}
          </div>
          <input
            type="search"
            className="admin-search"
            placeholder="Search email or name"
            aria-label="Search users"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table admin-users-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Calculator use</th>
                <th>Last active</th>
                <th>Pro</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((user) => {
                const lastActive = user.lastActivity ?? user.lastSignInAt;
                return (
                  <Fragment key={user.email}>
                    <tr>
                      <td data-label="User">
                        {user.id ? (
                          <Link to="/admin/users/$userId" params={{ userId: user.id }}>
                            {user.email}
                          </Link>
                        ) : (
                          user.email
                        )}
                        <small>
                          {user.id
                            ? [user.name, `joined ${formatDate(user.createdAt)}`]
                                .filter(Boolean)
                                .join(" · ")
                            : "No account yet"}
                        </small>
                      </td>
                      <td data-label="Calculator use">{calculatorUse(user)}</td>
                      <td
                        data-label="Last active"
                        title={formatDate(lastActive)}
                        suppressHydrationWarning
                      >
                        {timeAgo(lastActive)}
                      </td>
                      <td data-label="Pro">
                        <ProBadge pro={user.pro} />
                      </td>
                      <td className="admin-row-actions">
                        <div>
                          {user.pro.status === "builtin" ? null : user.pro.status === "pro" ? (
                            <RevokeProButton email={user.email} onDone={done} />
                          ) : (
                            <button
                              type="button"
                              className="admin-button"
                              aria-expanded={granting === user.email}
                              onClick={() =>
                                setGranting(granting === user.email ? null : user.email)
                              }
                            >
                              Grant Pro
                            </button>
                          )}
                          <EmailUserButton email={user.email} />
                        </div>
                      </td>
                    </tr>
                    {granting === user.email ? (
                      <tr className="admin-grant-row">
                        <td colSpan={5}>
                          <GrantProForm
                            email={user.email}
                            onDone={done}
                            onCancel={() => setGranting(null)}
                          />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {shown.length === 0 ? (
            <p className="admin-muted">{query ? "No users match." : EMPTY_MESSAGE[filter]}</p>
          ) : null}
        </div>
      </section>
    </main>
  );
}
