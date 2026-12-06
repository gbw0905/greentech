import { test } from "node:test";
import assert from "node:assert/strict";
import { adminHostRedirect, adminPortalHost } from "../src/features/admin/admin-host.ts";

const admin = "admin.globalbioenergywatch.org";
const go = (url, host = admin) => adminHostRedirect(new URL(url), host);

test("reads the admin host from VITE_ADMIN_PORTAL_URL", () => {
  assert.equal(adminPortalHost("https://Admin.GlobalBioenergyWatch.org/"), admin);
  assert.equal(adminPortalHost("/admin"), null);
  assert.equal(adminPortalHost(undefined), null);
});

test("no admin host configured: nothing redirects", () => {
  assert.equal(go("https://globalbioenergywatch.org/admin", null), null);
  assert.equal(go("http://localhost:3000/admin", null), null);
});

test("admin host root opens the portal", () => {
  assert.equal(go(`https://${admin}/`), `https://${admin}/admin`);
});

test("admin host keeps admin pages, APIs, server functions and static files", () => {
  for (const path of [
    "/admin",
    "/admin/civanta-audit",
    "/api/auth/sign-in",
    "/api/auth/callback?code=x",
    "/_serverFn/abc",
    "/assets/index-123.js",
    "/favicon.png",
  ]) {
    assert.equal(go(`https://${admin}${path}`), null, path);
  }
});

test("admin host sends public pages to the main site", () => {
  assert.equal(
    go(`https://${admin}/pricing?plan=pro`),
    "https://globalbioenergywatch.org/pricing?plan=pro",
  );
  assert.equal(
    go(`https://${admin}/administrator`),
    "https://globalbioenergywatch.org/administrator",
  );
});

test("main site sends /admin pages to the admin host", () => {
  assert.equal(
    go("https://globalbioenergywatch.org/admin/civanta-audit"),
    `https://${admin}/admin/civanta-audit`,
  );
  assert.equal(go("https://www.globalbioenergywatch.org/admin"), `https://${admin}/admin`);
  assert.equal(go("https://globalbioenergywatch.org/pricing"), null);
  assert.equal(go("https://globalbioenergywatch.org/api/admin/civanta-audit"), null);
});

test("previews and localhost are left alone", () => {
  assert.equal(go("https://greentech-abc.vercel.app/admin"), null);
  assert.equal(go("http://localhost:3000/admin"), null);
});
