import { queryOptions } from "@tanstack/react-query";
import { getPolicyFeed, getPolicyHeadlines } from "./server-functions";
import type { PolicyFeed, PolicyHeadlines } from "./contracts";

export const feedQuery = queryOptions({
  queryKey: ["policy-feed"],
  queryFn: () => getPolicyFeed(),
  staleTime: 2 * 60 * 1000,
  refetchInterval: 2 * 60 * 1000,
  refetchOnWindowFocus: true,
  retry: 3,
});

/** Newest updates and country counts: what the homepage, ticker and footer need. */
export const headlinesQuery = queryOptions({
  queryKey: ["policy-headlines"],
  queryFn: () => getPolicyHeadlines(),
  staleTime: 2 * 60 * 1000,
  refetchInterval: 2 * 60 * 1000,
  refetchOnWindowFocus: true,
  retry: 3,
});

/**
 * Loads the feed on the server so updates ship inside the HTML for every
 * visitor, even if their browser's follow-up request fails. Never throws:
 * on failure the client query simply fetches and retries.
 */
export async function loadFeed(): Promise<{ feed: PolicyFeed | null }> {
  try {
    return { feed: (await getPolicyFeed()) as PolicyFeed };
  } catch {
    return { feed: null };
  }
}

/** Query options seeded with server-rendered data when it is available. */
export function feedQueryWithInitial(initial: PolicyFeed | null) {
  return initial ? { ...feedQuery, initialData: initial } : feedQuery;
}

export function headlinesQueryWithInitial(initial: PolicyHeadlines | null) {
  return initial ? { ...headlinesQuery, initialData: initial } : headlinesQuery;
}
