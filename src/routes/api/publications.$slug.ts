import { createFileRoute } from "@tanstack/react-router";
import { createCookieClient } from "@/integrations/supabase/cookie-client.server";
import { reportFiles } from "@/features/insights/server/report-files.server";

export const Route = createFileRoute("/api/publications/$slug")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Cookie" });
        const report = reportFiles.get(params.slug);
        if (!report) return new Response(null, { status: 404, headers });

        const { client, applyToResponse } = createCookieClient(request);
        const { data, error } = await client.auth.getUser();
        if (error || !data.user) {
          return applyToResponse(new Response(null, { status: 401, headers }));
        }

        const download = new URL(request.url).searchParams.has("download");
        headers.set("Content-Type", "application/pdf");
        headers.set(
          "Content-Disposition",
          `${download ? "attachment" : "inline"}; filename="${report.name}"`,
        );
        const body = Buffer.from(report.dataUrl.split(",")[1]!, "base64");
        return applyToResponse(new Response(body, { headers }));
      },
    },
  },
});
