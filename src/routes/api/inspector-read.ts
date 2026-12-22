import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/inspector-read")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleInspectorRead } =
          await import("@/features/inspector/server/read-document.server");
        return handleInspectorRead(request);
      },
    },
  },
});
