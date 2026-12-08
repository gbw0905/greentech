/**
 * Pages Vercel's CDN may serve to every signed-out visitor. Vercel leaves cookies out of its
 * cache key, so signed-in visitors can receive the same copy: these pages must render nothing
 * visitor-specific on the server (the browser asks /api/auth/session instead).
 */
const SHARED_PAGES = new Set(["/"]);

/** CDN only (browsers revalidate every time): fresh for a minute, then refreshed in the background. */
export const SHARED_CDN_CACHE = "s-maxage=60, stale-while-revalidate=600";

/** Supabase session cookies: sb-<ref>-auth-token, its .0/.1 chunks and the PKCE verifier. */
export function hasAuthCookie(cookieHeader: string | null) {
  return /(?:^|;\s*)sb-[^=;\s]+-auth-token/.test(cookieHeader ?? "");
}

/** A signed-out GET of a shared page: rendered without a session and cacheable at the CDN. */
export function isSharedPageRequest(request: Request) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (!SHARED_PAGES.has(new URL(request.url).pathname)) return false;
  return !hasAuthCookie(request.headers.get("cookie"));
}
