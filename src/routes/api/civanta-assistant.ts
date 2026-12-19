import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/civanta-assistant")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleCivantaAssistant } = await import("@/features/civanta/assistant.server");
        return handleCivantaAssistant(request);
      },
    },
  },
});
