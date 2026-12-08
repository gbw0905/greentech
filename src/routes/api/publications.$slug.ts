import { createFileRoute } from "@tanstack/react-router";
import { createCookieClient } from "@/integrations/supabase/cookie-client.server";

export const Route = createFileRoute("/api/publications/$slug")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Cookie" });

        const { client, applyToResponse } = createCookieClient(request);
        const { data, error } = await client.auth.getUser();
        if (error || !data.user) {
          return applyToResponse(new Response(null, { status: 401, headers }));
        }

        // The full PDF lives in private storage; signed-in readers get a short signed link.
        const { fullReportLink } = await import("@/features/insights/publications.server");
        const download = new URL(request.url).searchParams.has("download");
        const link = await fullReportLink(params.slug, download);
        if (!link) return applyToResponse(new Response(null, { status: 404, headers }));

        headers.set("Location", link);
        return applyToResponse(new Response(null, { status: 302, headers }));
      },
    },
  },
});
