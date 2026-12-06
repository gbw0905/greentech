/** Hostname of the admin subdomain from VITE_ADMIN_PORTAL_URL, or null when it isn't an absolute URL. */
export function adminPortalHost(portalUrl: string | undefined): string | null {
  try {
    return portalUrl ? new URL(portalUrl).hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** The public site's host for an admin host: "admin.example.org" -> "example.org". */
export function mainSiteHost(adminHost: string) {
  return adminHost.split(".").slice(1).join(".");
}

function isAdminPath(path: string) {
  return path === "/admin" || path.startsWith("/admin/");
}

/** API routes, server functions and static files work on every host. */
function isSharedPath(path: string) {
  return (
    path.startsWith("/api/") ||
    path.startsWith("/_serverFn/") ||
    path.startsWith("/assets/") ||
    /\.[a-z0-9]+$/i.test(path)
  );
}

/**
 * Where a request should be redirected so the admin portal only lives on the admin subdomain:
 * - admin host: "/" goes to /admin, public pages go to the main site.
 * - main site (and its other subdomains): /admin pages go to the admin host.
 * Returns null when no redirect is needed, including when no admin host is configured
 * (local dev, *.vercel.app previews), so /admin keeps working there.
 */
export function adminHostRedirect(url: URL, adminHost: string | null): string | null {
  if (!adminHost) return null;
  const host = url.hostname.toLowerCase();
  const path = url.pathname;
  const siteHost = mainSiteHost(adminHost);

  if (host === adminHost) {
    if (path === "/") return `https://${adminHost}/admin`;
    if (isAdminPath(path) || isSharedPath(path)) return null;
    return `https://${siteHost}${path}${url.search}`;
  }

  const onSite = host === siteHost || host.endsWith(`.${siteHost}`);
  if (onSite && isAdminPath(path)) return `https://${adminHost}${path}${url.search}`;
  return null;
}
