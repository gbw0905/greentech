import { createFileRoute } from "@tanstack/react-router";
import { createCookieClient } from "@/integrations/supabase/cookie-client.server";
import { premiumStatusForEmail } from "@/features/premium/access.server";

// Dedicated Excel permission; does not confer general site administration.
function excelAdministrator(user: { email?: string; email_confirmed_at?: string } | null) {
  const allowed = new Set((process.env["CIVANTA_EXCEL_ADMIN_EMAILS"] ?? "")
    .split(",").map(email => email.trim().toLowerCase()).filter(Boolean));
  return Boolean(user?.email_confirmed_at && user.email && allowed.has(user.email.toLowerCase()));
}

function excelProtectionVerifier(password: string) {
  let hash = 0;
  for (let i = password.length - 1; i >= 0; i--) {
    hash = ((hash << 1) & 0x7fff) | (hash >>> 14);
    hash ^= password.charCodeAt(i);
  }
  hash = ((hash << 1) & 0x7fff) | (hash >>> 14);
  return (hash ^ password.length ^ 0xce4b).toString(16).toUpperCase().padStart(4, "0");
}

export const Route = createFileRoute("/api/civanta-access")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
        try {
          const { client, applyToResponse } = createCookieClient(request);
          const { data, error } = await client.auth.getUser();
          const access =
            !error && data.user
              ? await premiumStatusForEmail(
                  client,
                  data.user.email_confirmed_at ? data.user.email : undefined,
                  request,
                )
              : { premium: false };
          const excelAdmin = !error && excelAdministrator(data.user);
          const mode = new URL(request.url).searchParams.get("excel");
          const password = process.env["CIVANTA_EXCEL_PROTECTION_PASSWORD"] ?? "";
          if (mode === "password" || mode === "protection") {
            const permitted = !error && Boolean(data.user) &&
              (mode === "password" ? excelAdmin : access.premium || excelAdmin);
            if (!permitted) return applyToResponse(Response.json({ error: "Forbidden" }, { status: 403, headers }));
            if (!/^[A-Za-z0-9]{12,15}$/.test(password))
              return applyToResponse(Response.json({ error: "Excel protection is not configured." }, { status: 503, headers }));
            return applyToResponse(Response.json(mode === "password"
              ? { password }
              : { verifier: excelProtectionVerifier(password) }, { headers }));
          }
          return applyToResponse(
            Response.json(
              { signedIn: !error && Boolean(data.user), premium: access.premium, excelAdmin },
              { headers },
            ),
          );
        } catch {
          return Response.json({ signedIn: false, premium: false }, { status: 503, headers });
        }
      },
    },
  },
});
