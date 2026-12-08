import { test } from "node:test";
import assert from "node:assert/strict";
import { hasAuthCookie, isSharedPageRequest } from "../src/infrastructure/http/shared-cache.ts";

const home = "https://www.globalbioenergywatch.org/";
const request = (url, init = {}) => new Request(url, init);

test("Supabase session cookies are recognised, other cookies are not", () => {
  assert.equal(hasAuthCookie("sb-xfjd-auth-token=abc"), true);
  assert.equal(hasAuthCookie("ph_x=1; sb-xfjd-auth-token.0=abc; sb-xfjd-auth-token.1=def"), true);
  assert.equal(hasAuthCookie("sb-xfjd-auth-token-code-verifier=v"), true);
  assert.equal(hasAuthCookie("ph_phc_123_posthog=%7B%7D; theme=dark"), false);
  assert.equal(hasAuthCookie("notsb-x-auth-token=1"), false);
  assert.equal(hasAuthCookie(""), false);
  assert.equal(hasAuthCookie(null), false);
});

test("only signed-out GET/HEAD requests for the homepage are shared", () => {
  assert.equal(isSharedPageRequest(request(home)), true);
  assert.equal(isSharedPageRequest(request(home + "?utm_source=x")), true);
  assert.equal(isSharedPageRequest(request(home, { method: "HEAD" })), true);
  assert.equal(isSharedPageRequest(request(home, { headers: { cookie: "ph_x=1" } })), true);
  assert.equal(
    isSharedPageRequest(request(home, { headers: { cookie: "sb-xfjd-auth-token=abc" } })),
    false,
  );
  assert.equal(isSharedPageRequest(request(home, { method: "POST" })), false);
  assert.equal(isSharedPageRequest(request(home + "about")), false);
  assert.equal(isSharedPageRequest(request(home + "profile")), false);
});
