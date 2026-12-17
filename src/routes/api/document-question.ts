import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/document-question")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleDocumentQuestion } =
          await import("@/features/documents/server/document-question.server");
        return handleDocumentQuestion(request);
      },
    },
  },
});
