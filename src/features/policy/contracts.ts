import type { FuelType, Region } from "./taxonomy";

export interface PolicyUpdate {
  id: string;
  title: string;
  category: "policy" | "market";
  summary: string;
  url: string;
  source: string;
  publishedAt: string | null;
  createdAt: string;
  region: Region;
  countrySlug: string | null;
  countryName: string | null;
  fuels: FuelType[];
}

export interface PolicyFeed {
  updates: PolicyUpdate[];
  fetchedAt: string;
  error: string | null;
}

/**
 * The small slice of the feed the homepage and site chrome need: the newest updates plus
 * per-country counts over the same 1,000-update window as the full feed.
 */
export interface PolicyHeadlines extends PolicyFeed {
  countryCounts: Record<string, number>;
  marketCounts: Record<string, number>;
}
