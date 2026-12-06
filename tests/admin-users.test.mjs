import { test } from "node:test";
import assert from "node:assert/strict";
import { isProActive, proStatus } from "../src/features/premium/pro-status.ts";
import {
  filterUsers,
  setProAccessInput,
  sortUsers,
} from "../src/features/admin/users-contracts.ts";

const now = Date.parse("2026-12-07T12:00:00Z");

test("Pro is active only while the row is active and not expired", () => {
  assert.equal(isProActive({ active: true, expires_at: null }, now), true);
  assert.equal(isProActive({ active: true }, now), true);
  assert.equal(isProActive({ active: true, expires_at: "2026-12-08T00:00:00Z" }, now), true);
  assert.equal(isProActive({ active: true, expires_at: "2026-12-06T00:00:00Z" }, now), false);
  assert.equal(isProActive({ active: false, expires_at: null }, now), false);
  assert.equal(isProActive(null, now), false);
});

test("Pro status labels built-in, active, expired, revoked and free accounts", () => {
  assert.equal(proStatus("Info@GlobalBioenergyWatch.org", null, now), "builtin");
  assert.equal(proStatus("a@x.com", { active: true, expires_at: null }, now), "pro");
  assert.equal(
    proStatus("a@x.com", { active: true, expires_at: "2026-01-01T00:00:00Z" }, now),
    "expired",
  );
  assert.equal(proStatus("a@x.com", { active: false }, now), "revoked");
  assert.equal(proStatus("a@x.com", undefined, now), "none");
});

const user = (email, overrides = {}) => ({
  id: email,
  email,
  name: null,
  provider: "email",
  createdAt: "2026-11-01T00:00:00Z",
  lastSignInAt: null,
  confirmed: true,
  plants: 0,
  calculations: 0,
  ciRuns: 0,
  lastActivity: null,
  pro: { status: "none", expiresAt: null, note: null },
  ...overrides,
});

const users = [
  user("free@x.com"),
  user("lead@x.com", { calculations: 3, lastActivity: "2026-12-05T00:00:00Z" }),
  user("pro@x.com", { plants: 1, pro: { status: "pro", expiresAt: null, note: null } }),
  user("expired@x.com", { ciRuns: 2, pro: { status: "expired", expiresAt: null, note: null } }),
];

test("leads are calculator users without Pro, including expired Pro", () => {
  assert.deepEqual(
    filterUsers(users, "leads", "").map((u) => u.email),
    ["lead@x.com", "expired@x.com"],
  );
  assert.deepEqual(
    filterUsers(users, "pro", "").map((u) => u.email),
    ["pro@x.com"],
  );
  assert.deepEqual(
    filterUsers(users, "all", "LEAD").map((u) => u.email),
    ["lead@x.com"],
  );
});

test("most recently active users come first", () => {
  assert.equal(sortUsers(users)[0].email, "lead@x.com");
});

test("grant input is normalised and rejects past expiry dates", () => {
  const parsed = setProAccessInput.parse({ email: " Someone@Example.COM ", action: "grant" });
  assert.equal(parsed.email, "someone@example.com");
  assert.equal(parsed.expiresAt, null);
  assert.equal(parsed.note, "");
  assert.throws(() =>
    setProAccessInput.parse({
      email: "a@x.com",
      action: "grant",
      expiresAt: "2020-01-01T00:00:00Z",
    }),
  );
  assert.throws(() => setProAccessInput.parse({ email: "not-an-email", action: "grant" }));
});

test("last-active labels read as relative time", async () => {
  const { timeAgo } = await import("../src/features/admin/users-contracts.ts");
  const day = 24 * 60 * 60 * 1000;
  const ago = (days) => new Date(now - days * day).toISOString();
  assert.equal(timeAgo(null, now), "—");
  assert.equal(timeAgo(ago(0.2), now), "today");
  assert.equal(timeAgo(ago(1), now), "yesterday");
  assert.equal(timeAgo(ago(5), now), "5 days ago");
  assert.equal(timeAgo(ago(21), now), "3 weeks ago");
  assert.equal(timeAgo(ago(90), now), "3 months ago");
  assert.equal(timeAgo("2024-03-01T00:00:00Z", now), "1 Mar 2024");
});

test("calculator use is one readable line", async () => {
  const { calculatorUse } = await import("../src/features/admin/users-contracts.ts");
  assert.equal(calculatorUse(user("a@x.com")), "Not used yet");
  assert.equal(
    calculatorUse(user("a@x.com", { calculations: 3, plants: 1, ciRuns: 2 })),
    "3 calculations · 1 plant · 2 saved runs",
  );
  assert.equal(calculatorUse(user("a@x.com", { calculations: 1 })), "1 calculation");
});
