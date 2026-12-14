import { createFileRoute } from "@tanstack/react-router";

// Pilot paused pending customer requirements. No AI calls or data processing.
export const Route = createFileRoute("/api/civanta-ai-audit")({
 server:{handlers:{POST:async()=>Response.json({error:"AI inventory review is currently unavailable."},{status:410,headers:{"Cache-Control":"no-store"}})}}
});
