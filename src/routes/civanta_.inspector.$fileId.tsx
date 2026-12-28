import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { FilePage } from "@/features/inspector/components/FilePage";
import { STEPS } from "@/features/inspector/steps";

export const Route = createFileRoute("/civanta_/inspector/$fileId")({
  validateSearch: z.object({ step: z.enum(STEPS).catch("evidence").default("evidence") }),
  head: () => ({
    meta: [
      { title: "Verification file | CIVanta Inspector" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VerificationFilePage,
});

function VerificationFilePage() {
  const { fileId } = Route.useParams();
  const { step } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <FilePage
      fileId={fileId}
      step={step}
      goTo={(next, replace = false) => void navigate({ search: { step: next }, replace })}
    />
  );
}
