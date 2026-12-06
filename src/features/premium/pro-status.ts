/** Accounts with Pro built into the code (see access.server.ts); not managed from the admin portal. */
export const CALCULATOR_OWNER_EMAIL = "asifurp09@gmail.com";
export const PRO_MEMBER_EMAILS = new Set([
  "asifhasan973@gmail.com",
  "info@globalbioenergywatch.org",
]);

export type ProRow = { active: boolean; expires_at?: string | null };

/** A premium_members row grants Pro while it is active and not past its expiry date. */
export function isProActive(row: ProRow | null | undefined, now = Date.now()) {
  if (!row?.active) return false;
  return !row.expires_at || new Date(row.expires_at).getTime() > now;
}

export type ProStatus = "builtin" | "pro" | "expired" | "revoked" | "none";

/** What the admin portal shows for an email's Pro access. */
export function proStatus(
  email: string,
  row: ProRow | null | undefined,
  now = Date.now(),
): ProStatus {
  const key = email.toLowerCase();
  if (key === CALCULATOR_OWNER_EMAIL || PRO_MEMBER_EMAILS.has(key)) return "builtin";
  if (!row) return "none";
  if (!row.active) return "revoked";
  return isProActive(row, now) ? "pro" : "expired";
}
