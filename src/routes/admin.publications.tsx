import { createFileRoute } from "@tanstack/react-router";
import { listAdminPublicationsFn } from "@/features/admin/server-functions";
import { PublicationsPage } from "@/features/admin/PublicationsPage";
import "@/features/admin/admin.css";

export const Route = createFileRoute("/admin/publications")({
  // Access is checked by the /admin layout route and again inside listAdminPublicationsFn.
  loader: () => listAdminPublicationsFn(),
  head: () => ({
    meta: [
      { title: "Publications | Admin | Global Bioenergy Watch" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPublications,
});

function AdminPublications() {
  return <PublicationsPage publications={Route.useLoaderData()} />;
}
