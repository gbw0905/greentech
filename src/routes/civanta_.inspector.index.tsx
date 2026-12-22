import { createFileRoute } from "@tanstack/react-router";
import { FileList } from "@/features/inspector/components/FileList";

export const Route = createFileRoute("/civanta_/inspector/")({
  head: () => ({
    meta: [
      { title: "CIVanta Inspector | Global Bioenergy Watch" },
      {
        name: "description",
        content:
          "Collect the evidence behind every carbon intensity input, check it and prepare an Excel file for your verifier.",
      },
    ],
  }),
  component: FileList,
});
