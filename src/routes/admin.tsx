import { createFileRoute, Outlet } from "@tanstack/react-router";
import { getAdminStatusFn } from "@/features/admin/server-functions";
import { AdminLogin, AdminNoAccess, AdminShell } from "@/features/admin/AdminGate";

export const Route = createFileRoute("/admin")({
  // Gate for every /admin page: login screen when signed out, "no access" for accounts that
  // aren't in the server-side ADMIN_EMAILS variable, the portal for admins. Admin APIs check again.
  loader: () => getAdminStatusFn(),
  head: () => ({
    meta: [
      { title: "Admin portal | Global Bioenergy Watch" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const status = Route.useLoaderData();
  if (!status.signedIn) return <AdminLogin />;
  if (!status.admin) return <AdminNoAccess email={status.email} />;
  return (
    <AdminShell email={status.email}>
      <Outlet />
    </AdminShell>
  );
}
