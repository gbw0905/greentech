import { Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import {
  calculatorUse,
  formatDate,
  timeAgo,
  type AdminUserDetail,
} from "@/features/admin/users-contracts";
import {
  EmailUserButton,
  GrantProForm,
  ProBadge,
  RevokeProButton,
} from "@/features/admin/ProAccess";
import { useFlash } from "@/features/admin/useFlash";

const ci = (value: number | null) => (value === null ? "—" : value.toFixed(2));

export function UserDetailPage({ detail }: { detail: AdminUserDetail }) {
  const router = useRouter();
  const { user, plants, calculations, ciRuns, events } = detail;
  const flash = useFlash();
  const done = async (message: string) => {
    await router.invalidate();
    flash.show(message);
  };
  const changeable = user.pro.status !== "builtin";

  return (
    <main className="admin-page">
      <Link to="/admin/users" className="admin-back">
        <ArrowLeft size={16} aria-hidden="true" />
        All users
      </Link>
      <header className="admin-heading admin-heading-row">
        <div>
          <span className="admin-eyebrow">User</span>
          <h1>{user.name ?? user.email}</h1>
          <p>
            {user.email}
            {user.confirmed ? "" : " · email not confirmed"}
          </p>
        </div>
        <EmailUserButton email={user.email} />
      </header>

      {flash.banner}

      <div className="admin-stat-row">
        <div className="admin-stat">
          <strong>{formatDate(user.createdAt)}</strong>
          <span>signed up</span>
        </div>
        <div className="admin-stat">
          <strong title={formatDate(user.lastSignInAt)} suppressHydrationWarning>
            {timeAgo(user.lastSignInAt)}
          </strong>
          <span>last sign-in</span>
        </div>
        <div className="admin-stat admin-stat-wide">
          <strong>{calculatorUse(user)}</strong>
          <span>calculator use</span>
        </div>
      </div>

      <section className="admin-card">
        <div className="admin-card-heading">
          <h2>Pro access</h2>
          <ProBadge pro={user.pro} />
        </div>
        {user.pro.note ? <p className="admin-muted">Note: {user.pro.note}</p> : null}
        {!changeable ? (
          <p className="admin-muted">This account always has Pro, so it can't be changed here.</p>
        ) : user.pro.status === "pro" ? (
          <div className="admin-pro-form-actions">
            <RevokeProButton email={user.email} onDone={done} />
          </div>
        ) : (
          <GrantProForm email={user.email} onDone={done} />
        )}
        {user.pro.status === "pro" ? (
          <details className="admin-matches">
            <summary>Change expiry or note</summary>
            <GrantProForm email={user.email} onDone={done} />
          </details>
        ) : null}

        <h3>History</h3>
        {events.length ? (
          <ul className="admin-history">
            {events.map((event) => (
              <li key={event.id}>
                <strong>{event.action === "grant" ? "Granted" : "Revoked"}</strong>
                {event.action === "grant"
                  ? event.expiresAt
                    ? ` until ${formatDate(event.expiresAt)}`
                    : " (no expiry)"
                  : ""}{" "}
                by {event.actorEmail} on {formatDate(event.createdAt)}
                {event.note ? <small>{event.note}</small> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="admin-muted">No changes made from the admin portal yet.</p>
        )}
      </section>

      <section className="admin-card">
        <h2>CIVanta plants</h2>
        {plants.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Plant</th>
                  <th>Pathway</th>
                  <th>Latest CI</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {plants.map((plant) => (
                  <tr key={plant.id}>
                    <td>
                      {plant.name}
                      {plant.calculated ? null : <small>not calculated yet</small>}
                    </td>
                    <td>{plant.pathwayLabel || "—"}</td>
                    <td>{ci(plant.latestCi)}</td>
                    <td>{formatDate(plant.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="admin-muted">No plants yet.</p>
        )}
      </section>

      <section className="admin-card">
        <h2>Recent calculations</h2>
        {calculations.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Plant</th>
                  <th>Pathway</th>
                  <th>CI (gCO₂e/MJ)</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {calculations.map((calc) => (
                  <tr key={calc.id}>
                    <td>{calc.plantName}</td>
                    <td>{calc.pathwayLabel || "—"}</td>
                    <td>{ci(calc.ci)}</td>
                    <td>{formatDate(calc.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="admin-muted">No calculations yet.</p>
        )}
      </section>

      <section className="admin-card">
        <h2>Saved CI calculator runs</h2>
        {ciRuns.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Scenario</th>
                  <th>Pathway</th>
                  <th>CI total</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {ciRuns.map((run) => (
                  <tr key={run.id}>
                    <td>{run.name}</td>
                    <td>{run.pathwayLabel || "—"}</td>
                    <td>{ci(run.ciTotal)}</td>
                    <td>{formatDate(run.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="admin-muted">No saved runs yet.</p>
        )}
      </section>
    </main>
  );
}
