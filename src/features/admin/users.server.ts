import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { proStatus } from "@/features/premium/pro-status";
import type { Admin } from "./admin-access.server";
import type {
  AdminPro,
  AdminProEvent,
  AdminUserDetail,
  AdminUserRow,
  SetProAccessInput,
} from "./users-contracts";
import { setProAccessInput } from "./users-contracts";

type PremiumRow = {
  email: string;
  active: boolean;
  expires_at?: string | null;
  note: string | null;
};
type Activity = {
  plants: number;
  calculations: number;
  ciRuns: number;
  lastActivity: string | null;
};

const NO_ACTIVITY: Activity = { plants: 0, calculations: 0, ciRuns: 0, lastActivity: null };

async function allAuthUsers() {
  const users: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Could not list users: ${error.message}`);
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}

async function premiumRows() {
  const { data, error } = await supabaseAdmin.from("premium_members").select("*").limit(10000);
  if (error) throw new Error(`Could not read Pro members: ${error.message}`);
  return new Map((data as PremiumRow[]).map((row) => [row.email.toLowerCase(), row]));
}

async function activityByUser() {
  const { data, error } = await supabaseAdmin.rpc("admin_user_activity");
  if (error) {
    throw new Error(
      `Could not read calculator activity (is migration 20261207120000_premium_admin applied?): ${error.message}`,
    );
  }
  return new Map(
    data.map((row) => [
      row.user_id,
      {
        plants: Number(row.plants),
        calculations: Number(row.calculations),
        ciRuns: Number(row.ci_runs),
        lastActivity: row.last_activity,
      },
    ]),
  );
}

function pro(email: string, row: PremiumRow | undefined): AdminPro {
  return {
    status: proStatus(email, row),
    expiresAt: row?.expires_at ?? null,
    note: row?.note ?? null,
  };
}

function userRow(user: User, activity: Activity, premium: PremiumRow | undefined): AdminUserRow {
  const email = (user.email ?? "").toLowerCase();
  const meta = user.user_metadata as { full_name?: unknown; name?: unknown };
  const name = typeof meta.full_name === "string" ? meta.full_name : meta.name;
  return {
    id: user.id,
    email,
    name: typeof name === "string" && name ? name : null,
    provider:
      typeof user.app_metadata["provider"] === "string" ? user.app_metadata["provider"] : null,
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at ?? null,
    confirmed: Boolean(user.email_confirmed_at),
    ...activity,
    pro: pro(email, premium),
  };
}

/** Every account with its calculator activity and Pro access, plus Pro granted to emails with no account. */
export async function listAdminUsers(): Promise<AdminUserRow[]> {
  const [users, premium, activity] = await Promise.all([
    allAuthUsers(),
    premiumRows(),
    activityByUser(),
  ]);
  const rows = users.map((user) =>
    userRow(
      user,
      activity.get(user.id) ?? NO_ACTIVITY,
      premium.get((user.email ?? "").toLowerCase()),
    ),
  );
  const accountEmails = new Set(rows.map((row) => row.email));
  for (const [email, row] of premium) {
    if (accountEmails.has(email)) continue;
    rows.push({
      id: null,
      email,
      name: null,
      provider: null,
      createdAt: null,
      lastSignInAt: null,
      confirmed: false,
      ...NO_ACTIVITY,
      pro: pro(email, row),
    });
  }
  return rows;
}

async function proEvents(email: string): Promise<AdminProEvent[]> {
  const { data, error } = await supabaseAdmin
    .from("premium_member_events")
    .select("id,action,expires_at,note,actor_email,created_at")
    .eq("email", email)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return [];
  return data.map((event) => ({
    id: event.id,
    action: event.action === "revoke" ? "revoke" : "grant",
    expiresAt: event.expires_at,
    note: event.note,
    actorEmail: event.actor_email,
    createdAt: event.created_at,
  }));
}

/** One account's Pro history and recent calculator work, or null when the account doesn't exist. */
export async function adminUserDetail(userId: string): Promise<AdminUserDetail | null> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error || !data.user) return null;
  const email = (data.user.email ?? "").toLowerCase();

  const count = (table: "civanta_plants" | "civanta_calculations" | "ci_runs") =>
    supabaseAdmin
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .then((result) => result.count ?? 0);

  const [premium, plants, calculations, ciRuns, events, counts] = await Promise.all([
    supabaseAdmin.from("premium_members").select("*").eq("email", email).maybeSingle(),
    supabaseAdmin
      .from("civanta_plants")
      .select("id,name,pathway_label,calculated,latest_ci,updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(50),
    supabaseAdmin
      .from("civanta_calculations")
      .select("id,plant_name,pathway_label,ci,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(25),
    supabaseAdmin
      .from("ci_runs")
      .select("id,name,pathway_label,ci_total,updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(25),
    proEvents(email),
    Promise.all([count("civanta_plants"), count("civanta_calculations"), count("ci_runs")]),
  ]);

  const plantRows = plants.data ?? [];
  const calculationRows = calculations.data ?? [];
  const ciRunRows = ciRuns.data ?? [];
  // The lists are capped and newest first, so counts come from count queries.
  const latest = [
    plantRows[0]?.updated_at,
    calculationRows[0]?.created_at,
    ciRunRows[0]?.updated_at,
  ]
    .filter((at): at is string => Boolean(at))
    .sort()
    .at(-1);
  const activity: Activity = {
    plants: counts[0],
    calculations: counts[1],
    ciRuns: counts[2],
    lastActivity: latest ?? null,
  };

  return {
    user: userRow(data.user, activity, (premium.data as PremiumRow | null) ?? undefined),
    plants: plantRows.map((plant) => ({
      id: plant.id,
      name: plant.name,
      pathwayLabel: plant.pathway_label,
      calculated: plant.calculated,
      latestCi: plant.latest_ci === null ? null : Number(plant.latest_ci),
      updatedAt: plant.updated_at,
    })),
    calculations: calculationRows.map((calc) => ({
      id: calc.id,
      plantName: calc.plant_name,
      pathwayLabel: calc.pathway_label,
      ci: Number(calc.ci),
      createdAt: calc.created_at,
    })),
    ciRuns: ciRunRows.map((run) => ({
      id: run.id,
      name: run.name,
      pathwayLabel: run.pathway_label,
      ciTotal: Number(run.ci_total),
      updatedAt: run.updated_at,
    })),
    events,
  };
}

/** Grants or revokes Pro for an email and logs who did it. Built-in Pro accounts can't be changed here. */
export async function setProAccess(raw: SetProAccessInput, admin: Admin) {
  const input = setProAccessInput.parse(raw);
  if (proStatus(input.email, null) === "builtin") {
    throw new Error("This account's Pro access is built into the code and can't be changed here.");
  }
  const note = input.note || null;

  if (input.action === "grant") {
    const { error } = await supabaseAdmin
      .from("premium_members")
      .upsert(
        { email: input.email, active: true, expires_at: input.expiresAt, note },
        { onConflict: "email" },
      );
    if (error) throw new Error(`Could not grant Pro: ${error.message}`);
  } else {
    const { error } = await supabaseAdmin
      .from("premium_members")
      .update({ active: false, ...(note ? { note } : {}) })
      .eq("email", input.email);
    if (error) throw new Error(`Could not revoke Pro: ${error.message}`);
  }

  const { error: logError } = await supabaseAdmin.from("premium_member_events").insert({
    email: input.email,
    action: input.action,
    expires_at: input.action === "grant" ? input.expiresAt : null,
    note,
    actor_email: admin.email,
  });
  if (logError) console.error("premium_member_events insert failed", logError);

  return { ok: true as const };
}
