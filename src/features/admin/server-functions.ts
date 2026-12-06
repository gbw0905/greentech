import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

export const getAdminAccessFn = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  if (!request) return { admin: false };
  const { adminFromRequest } = await import("./admin-access.server");
  return { admin: Boolean(await adminFromRequest(request)) };
});

/** Signed-in state for the admin portal gate: login screen, "no access" page, or the portal. */
export const getAdminStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  if (!request) return { signedIn: false, email: null, admin: false };
  const { adminStatusFromRequest } = await import("./admin-access.server");
  const status = await adminStatusFromRequest(request);
  return { signedIn: status.signedIn, email: status.email, admin: Boolean(status.admin) };
});
