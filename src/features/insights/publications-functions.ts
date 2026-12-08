import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const listPublicationsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { listPublishedPublications } = await import("./publications.server");
  return listPublishedPublications();
});

export const getPublicationFn = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ slug: z.string().min(1).max(120) }).parse(input))
  .handler(async ({ data }) => {
    const { publishedPublication } = await import("./publications.server");
    return publishedPublication(data.slug);
  });
