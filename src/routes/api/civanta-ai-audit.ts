import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/civanta-ai-audit")({
 server:{handlers:{POST:async({request})=>{
  const {handleCivantaAiAudit}=await import("@/features/civanta/ai-audit.server");
  return handleCivantaAiAudit(request);
 }}}
});
