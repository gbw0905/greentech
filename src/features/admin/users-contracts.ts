import { z } from "zod";
import type { ProStatus } from "../premium/pro-status.ts";

export type AdminPro = { status: ProStatus; expiresAt: string | null; note: string | null };

/** One row of the admin Users table. Accounts are null for Pro granted to an email with no account yet. */
export type AdminUserRow = {
  id: string | null;
  email: string;
  name: string | null;
  provider: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
  confirmed: boolean;
  plants: number;
  calculations: number;
  ciRuns: number;
  lastActivity: string | null;
  pro: AdminPro;
};

export type AdminProEvent = {
  id: string;
  action: "grant" | "revoke";
  expiresAt: string | null;
  note: string | null;
  actorEmail: string;
  createdAt: string;
};

export type AdminUserDetail = {
  user: AdminUserRow;
  plants: {
    id: string;
    name: string;
    pathwayLabel: string;
    calculated: boolean;
    latestCi: number | null;
    updatedAt: string;
  }[];
  calculations: {
    id: string;
    plantName: string;
    pathwayLabel: string;
    ci: number;
    createdAt: string;
  }[];
  ciRuns: { id: string; name: string; pathwayLabel: string; ciTotal: number; updatedAt: string }[];
  events: AdminProEvent[];
};

export const setProAccessInput = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email({ error: "Enter a valid email address." })),
    action: z.enum(["grant", "revoke"]),
    expiresAt: z.iso.datetime({ offset: true }).nullable().default(null),
    note: z.string().trim().max(500).default(""),
  })
  .refine((input) => !input.expiresAt || new Date(input.expiresAt).getTime() > Date.now(), {
    error: "The expiry date must be in the future.",
    path: ["expiresAt"],
  });

export type SetProAccessInput = z.input<typeof setProAccessInput>;

export const userIdInput = z.object({ userId: z.uuid() });

/** Users-table filters: everyone, Pro now, or calculator users without Pro (the leads). */
export type UserFilter = "all" | "pro" | "leads";

export function hasPro(user: AdminUserRow) {
  return user.pro.status === "pro" || user.pro.status === "builtin";
}

export function usesCalculator(user: AdminUserRow) {
  return user.plants + user.calculations + user.ciRuns > 0;
}

export function filterUsers(users: AdminUserRow[], filter: UserFilter, query: string) {
  const q = query.trim().toLowerCase();
  return users.filter((user) => {
    if (filter === "pro" && !hasPro(user)) return false;
    if (filter === "leads" && (hasPro(user) || !usesCalculator(user))) return false;
    if (!q) return true;
    return user.email.includes(q) || (user.name?.toLowerCase().includes(q) ?? false);
  });
}

/** Most recently active first; accounts with no calculator use fall back to their last sign-in. */
export function sortUsers(users: AdminUserRow[]) {
  const time = (user: AdminUserRow) =>
    Math.max(
      user.lastActivity ? Date.parse(user.lastActivity) : 0,
      user.lastSignInAt ? Date.parse(user.lastSignInAt) : 0,
      user.createdAt ? Date.parse(user.createdAt) : 0,
    );
  return [...users].sort((a, b) => time(b) - time(a));
}

/** Dates in UTC so the server render and the browser agree. */
export function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** "today", "3 days ago", "2 months ago"; older than a year falls back to the date. */
export function timeAgo(value: string | null, now = Date.now()) {
  if (!value) return "—";
  const days = Math.floor((now - Date.parse(value)) / DAY_MS);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  return formatDate(value);
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** One readable line for the calculator columns, e.g. "3 calculations · 1 plant". */
export function calculatorUse(user: AdminUserRow) {
  const parts = [
    user.calculations ? plural(user.calculations, "calculation") : null,
    user.plants ? plural(user.plants, "plant") : null,
    user.ciRuns ? plural(user.ciRuns, "saved run") : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Not used yet";
}
