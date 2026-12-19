import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import "@/features/admin/admin.css";

export const Route = createFileRoute("/admin/")({
  // Access is checked by the /admin layout route (src/routes/admin.tsx).
  head: () => ({
    meta: [
      { title: "Admin portal | Global Bioenergy Watch" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminHome,
});

function AdminHome() {
  return (
    <main className="admin-page">
      <header className="admin-heading">
        <span className="admin-eyebrow">Admin</span>
        <h1>Admin portal</h1>
        <p>Internal tools for running Global Bioenergy Watch.</p>
      </header>
      <section className="admin-card">
        <h2>Users &amp; Pro access</h2>
        <p className="admin-muted">
          See who is using the calculator, then grant or revoke Pro access.
        </p>
        <Link to="/admin/users" className="admin-button">
          Open users
          <ArrowRight size={16} />
        </Link>
      </section>
      <section className="admin-card">
        <h2>Publications</h2>
        <p className="admin-muted">
          Upload, edit, reorder and publish the reports on About us → Publications.
        </p>
        <Link to="/admin/publications" className="admin-button">
          Open publications
          <ArrowRight size={16} />
        </Link>
      </section>
      <section className="admin-card">
        <h2>CIVanta engine audit</h2>
        <p className="admin-muted">
          Check the calculation manual or review workbook against the live CIVanta engine.
        </p>
        <Link to="/admin/civanta-audit" className="admin-button">
          Open audit
          <ArrowRight size={16} />
        </Link>
      </section>
      <section className="admin-card" id="civanta-ai-settings" aria-labelledby="civanta-ai-title">
        <h2 id="civanta-ai-title">CIVanta AI Settings</h2>
        <p className="admin-muted">Claude is not connected. CIVanta Assistant answers supported questions locally.</p>
        <p className="admin-muted">
          When Claude is integrated, configure the model and API key on the server.
        </p>
      </section>
    </main>
  );
}
