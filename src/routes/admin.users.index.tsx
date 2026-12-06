import { createFileRoute } from "@tanstack/react-router";
import { listAdminUsersFn } from "@/features/admin/server-functions";
import { UsersPage } from "@/features/admin/UsersPage";
import "@/features/admin/admin.css";

export const Route = createFileRoute("/admin/users/")({
  // Access is checked by the /admin layout route and again inside listAdminUsersFn.
  loader: () => listAdminUsersFn(),
  head: () => ({
    meta: [
      { title: "Users | Admin | Global Bioenergy Watch" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminUsers,
});

function AdminUsers() {
  return <UsersPage users={Route.useLoaderData()} />;
}
