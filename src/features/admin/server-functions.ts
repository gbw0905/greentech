import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { setProAccessInput, userIdInput } from "./users-contracts";
import {
  moveInput,
  publicationIdInput,
  savePublicationInput,
  setPublishedInput,
  uploadRequestInput,
} from "./publications-contracts";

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

/** The signed-in admin, or an error for everyone else. Every admin data function starts here. */
async function requireAdmin() {
  const request = getRequest();
  const { adminFromRequest } = await import("./admin-access.server");
  const admin = request ? await adminFromRequest(request) : null;
  if (!admin) throw new Error("Not found");
  return admin;
}

export const listAdminUsersFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const { listAdminUsers } = await import("./users.server");
  return listAdminUsers();
});

export const getAdminUserFn = createServerFn({ method: "GET" })
  .validator((input: unknown) => userIdInput.parse(input))
  .handler(async ({ data }) => {
    await requireAdmin();
    const { adminUserDetail } = await import("./users.server");
    return adminUserDetail(data.userId);
  });

export const setProAccessFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => setProAccessInput.parse(input))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const { setProAccess } = await import("./users.server");
    return setProAccess(data, admin);
  });

export const listAdminPublicationsFn = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const { listAdminPublications } = await import("./publications.server");
  return listAdminPublications();
});

export const createPublicationUploadsFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => uploadRequestInput.parse(input))
  .handler(async ({ data }) => {
    await requireAdmin();
    const { createPublicationUploads } = await import("./publications.server");
    return createPublicationUploads(data);
  });

export const savePublicationFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => savePublicationInput.parse(input))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const { savePublication } = await import("./publications.server");
    return savePublication(data, admin);
  });

export const setPublicationPublishedFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => setPublishedInput.parse(input))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const { setPublished } = await import("./publications.server");
    await setPublished(data.id, data.isPublished, admin);
  });

export const movePublicationFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => moveInput.parse(input))
  .handler(async ({ data }) => {
    await requireAdmin();
    const { movePublication } = await import("./publications.server");
    await movePublication(data);
  });

export const deletePublicationFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => publicationIdInput.parse(input))
  .handler(async ({ data }) => {
    await requireAdmin();
    const { deletePublication } = await import("./publications.server");
    await deletePublication(data.id);
  });
