import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { InspectorShell } from "@/features/inspector/components/InspectorShell";
import { SetupForm } from "@/features/inspector/components/SetupForm";
import { PageSkeleton } from "@/features/inspector/components/Skeleton";
import { StepBar } from "@/features/inspector/components/StepBar";
import { clearNewFileName, readNewFileName } from "@/features/inspector/new-file-name";
import { createFile } from "@/features/inspector/store";

export const Route = createFileRoute("/civanta_/inspector/new")({
  validateSearch: z.object({ calculation: z.string().uuid().optional().catch(undefined) }),
  head: () => ({
    meta: [
      { title: "New verification file | CIVanta Inspector" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NewFilePage,
});

function NewFilePage() {
  const { calculation } = Route.useSearch();
  const navigate = Route.useNavigate();
  /** Undefined until read from the browser. A copied calculation brings its own name. */
  const [name, setName] = useState<string>();
  useEffect(() => {
    if (calculation || name) return;
    const given = readNewFileName();
    if (given) setName(given);
    else void navigate({ to: "/civanta/inspector", replace: true });
  }, [calculation, name, navigate]);

  return (
    <InspectorShell>
      <Link to="/civanta/inspector" className="inspector-back">
        ← Verification files
      </Link>
      {!calculation && !name ? (
        <PageSkeleton />
      ) : (
        <>
          <h1>{calculation ? "New verification file" : name}</h1>
          <p className="inspector-muted">
            {!calculation && "New verification file. "}One file covers one plant and one reporting
            period.
          </p>
          <StepBar step="setup" finished={[]} onOpen={() => {}} />
          <SetupForm
            name={calculation ? undefined : name}
            calculationId={calculation}
            submitLabel="Save and add evidence"
            onSubmit={async (input) => {
              const { id } = await createFile(input);
              await navigate({
                to: "/civanta/inspector/$fileId",
                params: { fileId: id },
                search: { step: "evidence" },
              });
              // Only now: without a name this page sends the member back to the list.
              clearNewFileName();
            }}
            onCancel={() => {
              void navigate({ to: "/civanta/inspector" }).then(clearNewFileName);
            }}
          />
        </>
      )}
    </InspectorShell>
  );
}
