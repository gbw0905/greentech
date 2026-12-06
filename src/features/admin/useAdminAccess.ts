import { useQuery } from "@tanstack/react-query";
import { useAuthSession } from "@/features/auth/hooks/useAuthSession";
import { getAdminAccessFn } from "@/features/admin/server-functions";

/** Where the admin portal lives: the admin subdomain once VITE_ADMIN_PORTAL_URL is set, /admin until then. */
export const ADMIN_PORTAL_URL = import.meta.env["VITE_ADMIN_PORTAL_URL"] || "/admin";

/** True when the signed-in user is on the server-side ADMIN_EMAILS list. Only drives UI; routes check again. */
export function useAdminAccess() {
  const { user, signedIn } = useAuthSession();
  const { data } = useQuery({
    queryKey: ["admin-access", user?.id ?? "anon"],
    queryFn: () => getAdminAccessFn(),
    enabled: signedIn,
    staleTime: 5 * 60 * 1000,
  });
  return signedIn && Boolean(data?.admin);
}
