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
        <h2>CIVanta engine audit</h2>
        <p className="admin-muted">
          Check the calculation manual or review workbook against the live CIVanta engine.
        </p>
        <Link to="/admin/civanta-audit" className="admin-button">
          Open audit
          <ArrowRight size={16} />
        </Link>
      </section>
    </main>
  );
}
