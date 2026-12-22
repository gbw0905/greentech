import type { ReactNode } from "react";
import { useMatches, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageMotion } from "@/components/PageMotion";
import { SiteHeader } from "@/components/SiteHeader";
import { ChatDock } from "@/features/assistant/components/ChatDock";
import { IntelligenceFooter } from "@/components/IntelligenceFooter";
import { feedQueryWithInitial, headlinesQueryWithInitial } from "@/features/policy/feed-query";
import type { PolicyFeed, PolicyHeadlines } from "@/features/policy/contracts";
import { LiveMarquee } from "@/features/markets/components/LiveMarquee";
import "./SiteLayout.css";

export function SiteLayout({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const matches = useMatches();
  // Seed the shared query with the existing route loader's feed before child components render.
  const loader = matches.find((match) => match.routeId === "/" || match.routeId === "/supply/")
    ?.loaderData as { feed?: PolicyFeed | null; headlines?: PolicyHeadlines | null } | undefined;
  // Seed only: pages without a server-loaded feed must not download all 1,000 updates here.
  const feed = loader?.feed ?? null;
  useQuery({ ...feedQueryWithInitial(feed), enabled: Boolean(feed) });
  useQuery(headlinesQueryWithInitial(loader?.headlines ?? null));

  return (
    <div
      data-home={pathname === "/" ? "true" : undefined}
      id="top"
      className="site-shell flex min-h-screen flex-col"
    >
      <div className="site-chrome">
        <SiteHeader
          activeSection={
            pathname.startsWith("/supply")
              ? "supply"
              : pathname === "/jobs"
                ? "jobs"
                : pathname === "/"
                  ? "markets"
                  : null
          }
        />
        <LiveMarquee />
      </div>
      <PageMotion pathname={pathname}>{children}</PageMotion>
      <IntelligenceFooter />
      {!/^\/assistant(\/|$)/.test(pathname) && <ChatDock />}
    </div>
  );
}
