import { createFileRoute } from "@tanstack/react-router";
import { createCookieClient } from "@/integrations/supabase/cookie-client.server";

export const Route = createFileRoute("/api/auth/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const origin = url.origin;
        const requested = url.searchParams.get("next");
        const next = requested === "/pricing" || requested === "/admin" ? requested : "/";
        // Admin sign-ins report errors on the admin login screen, not the public /auth page.
        const errorPage = next === "/admin" ? "/admin" : "/auth";

        if (!code) {
          return new Response(null, {
            status: 302,
            headers: { location: `${origin}${errorPage}?error=missing_code` },
          });
        }

        const { client, applyToResponse } = createCookieClient(request);
        const { error } = await client.auth.exchangeCodeForSession(code);

        if (error) {
          return applyToResponse(
            new Response(null, {
              status: 302,
              headers: {
                location: `${origin}${errorPage}?error=Sign-in%20could%20not%20be%20completed`,
              },
            }),
          );
        }

        return applyToResponse(
          new Response(null, {
            status: 302,
            headers: { location: `${origin}${next === "/" ? "" : next}` },
          }),
        );
      },
    },
  },
});
