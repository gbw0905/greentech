import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/civanta-pdf-inputs")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { readInventoryPdf } = await import("@/features/civanta/pdf-inputs.server");
        return readInventoryPdf(request);
      },
    },
  },
});
