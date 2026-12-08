import type { QueryClient } from "@tanstack/react-query";
import { feedQuery, headlinesQuery } from "./feed-query";
import type { PolicyFeed, PolicyHeadlines } from "./contracts";

/** Reuse the live client query during navigation; initial SSR still reads the same endpoint. */
export async function loadNavigationFeed(
  queryClient: QueryClient,
): Promise<{ feed: PolicyFeed | null }> {
  try {
    // ensureQueryData also joins an in-flight request and returns cached data immediately.
    // Mounted useQuery observers retain their existing background refresh intervals.
    const feed = await queryClient.ensureQueryData({ ...feedQuery, retry: false });
    return { feed };
  } catch {
    return { feed: null };
  }
}

/** Same as loadNavigationFeed, for the small headlines query. */
export async function loadNavigationHeadlines(
  queryClient: QueryClient,
): Promise<{ headlines: PolicyHeadlines | null }> {
  try {
    const headlines = await queryClient.ensureQueryData({ ...headlinesQuery, retry: false });
    return { headlines };
  } catch {
    return { headlines: null };
  }
}
