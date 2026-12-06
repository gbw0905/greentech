import { createFileRoute } from "@tanstack/react-router";
import { CivantaAuditPage } from "@/features/admin/CivantaAuditPage";

export const Route = createFileRoute("/admin/civanta-audit")({
  // Access is checked by the /admin layout route (src/routes/admin.tsx).
  head: () => ({
    meta: [
      { title: "CIVanta engine audit | Global Bioenergy Watch" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: CivantaAuditPage,
});
