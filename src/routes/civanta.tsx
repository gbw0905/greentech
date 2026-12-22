import { createFileRoute } from "@tanstack/react-router";
import { CivantaHome } from "@/features/civanta/CivantaHome";

export const Route = createFileRoute("/civanta")({
  head: () => ({
    meta: [
      { title: "CIVanta | Global Bioenergy Watch" },
      {
        name: "description",
        content:
          "Calculate a plant's carbon intensity, or check the evidence behind it and prepare an Excel file for your verifier.",
      },
    ],
  }),
  component: CivantaHome,
});
