import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { FuelType, Region } from "./taxonomy";
import type { PolicyFeed, PolicyHeadlines, PolicyUpdate } from "./contracts";

function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/**
 * When the archive last received data from the collection job. `updated_at` is
 * bumped by a trigger whenever the ingest upserts a row, so the newest value is
 * the time of the last successful collection — not the time of this request.
 */
async function lastCollectedAt(): Promise<string | null> {
  const { data, error } = await publicClient()
    .from("policy_updates")
    .select("updated_at")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return data.updated_at;
}

/** Rows the full feed shows; headline counts use the same window. */
const FEED_LIMIT = 1000;
/** Newest updates shipped with the homepage and the site-wide ticker. */
const HEADLINE_LIMIT = 12;

const FEED_COLUMNS =
  "url,title,summary,source,published_at,region,country_slug,country_name,fuels,created_at,category";

type FeedRow = Pick<
  Database["public"]["Tables"]["policy_updates"]["Row"],
  | "url"
  | "title"
  | "summary"
  | "source"
  | "published_at"
  | "region"
  | "country_slug"
  | "country_name"
  | "fuels"
  | "created_at"
  | "category"
>;

function newestFirst(columns: string, limit: number) {
  return publicClient()
    .from("policy_updates")
    .select(columns)
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(limit);
}

function toUpdate(r: FeedRow): PolicyUpdate {
  return {
    id: r.url,
    title: r.title,
    category: r.category === "market" ? "market" : "policy",
    summary: r.summary ?? "",
    url: r.url,
    source: r.source ?? "",
    publishedAt: r.published_at,
    createdAt: r.created_at ?? r.published_at ?? "",
    region: (r.region ?? "Global") as Region,
    countrySlug: r.country_slug,
    countryName: r.country_name,
    fuels: (r.fuels ?? []) as FuelType[],
  };
}

async function readFeed(): Promise<PolicyFeed> {
  const [collectedAt, result] = await Promise.all([
    lastCollectedAt(),
    newestFirst(FEED_COLUMNS, FEED_LIMIT),
  ]);
  const { data, error } = result;
  // Empty string (not "now") when unknown, so the UI never shows today's date
  // for data that may be older.
  const fetchedAt = collectedAt ?? "";

  if (error) {
    console.error("policy feed lookup failed", error);
    return { updates: [], fetchedAt, error: "Could not load policy updates." };
  }

  return {
    updates: ((data ?? []) as unknown as FeedRow[]).map(toUpdate),
    fetchedAt,
    error: null,
  };
}

async function readHeadlines(): Promise<PolicyHeadlines> {
  const [collectedAt, latest, countries] = await Promise.all([
    lastCollectedAt(),
    newestFirst(FEED_COLUMNS, HEADLINE_LIMIT),
    newestFirst("country_slug,category", FEED_LIMIT),
  ]);
  const fetchedAt = collectedAt ?? "";
  const error = latest.error ?? countries.error;
  if (error) {
    console.error("policy headlines lookup failed", error);
    return {
      updates: [],
      countryCounts: {},
      marketCounts: {},
      fetchedAt,
      error: "Could not load policy updates.",
    };
  }

  const countryCounts: Record<string, number> = {};
  const marketCounts: Record<string, number> = {};
  for (const { country_slug: slug, category } of (countries.data ?? []) as unknown as Pick<
    FeedRow,
    "country_slug" | "category"
  >[]) {
    if (!slug) continue;
    countryCounts[slug] = (countryCounts[slug] ?? 0) + 1;
    if (category === "market") marketCounts[slug] = (marketCounts[slug] ?? 0) + 1;
  }
  return {
    updates: ((latest.data ?? []) as unknown as FeedRow[]).map(toUpdate),
    countryCounts,
    marketCounts,
    fetchedAt,
    error: null,
  };
}

/**
 * Read-only: visitors never trigger collection. The archive is filled by the
 * scheduled ingest (`/api/public/ingest-policy` and `/api/public/scheduled-jobs`).
 */
export const getPolicyFeed = createServerFn({ method: "GET" }).handler(async () => readFeed());

/** The newest updates and per-country counts, without shipping the whole feed. */
export const getPolicyHeadlines = createServerFn({ method: "GET" }).handler(async () =>
  readHeadlines(),
);
