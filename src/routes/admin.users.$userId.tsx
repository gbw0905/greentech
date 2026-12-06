import { createFileRoute, notFound } from "@tanstack/react-router";
import { getAdminUserFn } from "@/features/admin/server-functions";
import { UserDetailPage } from "@/features/admin/UserDetailPage";
import "@/features/admin/admin.css";

export const Route = createFileRoute("/admin/users/$userId")({
  // Access is checked by the /admin layout route and again inside getAdminUserFn.
  loader: async ({ params }) => {
    const detail = await getAdminUserFn({ data: { userId: params.userId } });
    if (!detail) throw notFound();
    return detail;
  },
  head: () => ({
    meta: [
      { title: "User | Admin | Global Bioenergy Watch" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminUser,
});

function AdminUser() {
  return <UserDetailPage detail={Route.useLoaderData()} />;
}
