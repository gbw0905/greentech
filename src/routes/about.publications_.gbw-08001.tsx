import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/about/publications_/gbw-08001")({
  beforeLoad: () => {
    throw redirect({ to: "/about/publications", statusCode: 301 });
  },
});
