import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { checkFile, summarize } from "../check";
import { checklistFor, pathwayLabel } from "../checklist";
import { formatPeriod } from "../format";
import { PROGRAMS } from "../programs";
import { getFile, updateFile } from "../store";
import { CheckStep } from "./CheckStep";
import { EvidenceStep } from "./EvidenceStep";
import { InspectorShell, Problem } from "./InspectorShell";
import { PackStep } from "./PackStep";
import { SetupForm } from "./SetupForm";

export const STEPS = ["setup", "evidence", "check", "pack"] as const;
export type Step = (typeof STEPS)[number];
const STEP_LABELS: Record<Step, string> = {
  setup: "Setup",
  evidence: "Evidence",
  check: "Check",
  pack: "Verifier pack",
};

export function FilePage({
  fileId,
  step,
  goTo,
}: {
  fileId: string;
  step: Step;
  goTo: (step: Step) => void;
}) {
  /** What the last step asked the next one to show. */
  const [target, setTarget] = useState<{ recordId?: string; inputKey?: string }>({});
  const open = (next: Step, show: typeof target = {}) => {
    setTarget(show);
    goTo(next);
  };
  const queryClient = useQueryClient();
  const queryKey = ["inspector-file", fileId];
  const query = useQuery({
    queryKey,
    queryFn: () => getFile(fileId),
    retry: false,
  });
  const detail = query.data;
  const checks = useMemo(
    () => (detail ? checkFile(checklistFor(detail.file), detail.file, detail.records) : []),
    [detail],
  );
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey }),
      queryClient.invalidateQueries({ queryKey: ["inspector-files"] }),
    ]);

  if (!detail)
    return (
      <InspectorShell>
        {query.isError ? (
          <Problem error={query.error} retry={() => void query.refetch()} />
        ) : (
          <p role="status">Loading verification file…</p>
        )}
      </InspectorShell>
    );

  const { file } = detail;
  const unresolved = summarize(checks).open.length;
  const done: Record<Step, boolean> = {
    setup: true,
    evidence:
      detail.records.length > 0 &&
      checks.every(
        (check) =>
          check.resolved ||
          !check.issues.some((issue) => issue === "no_evidence" || issue === "wrong_unit"),
      ),
    check: unresolved === 0,
    pack: false,
  };
  return (
    <InspectorShell>
      <Link to="/civanta/inspector" className="inspector-back">
        ← Verification files
      </Link>
      <h1>{file.plantName}</h1>
      <p className="inspector-muted">
        {pathwayLabel(file.pathwayId)} · {PROGRAMS[file.program].label} ·{" "}
        {formatPeriod(file.periodStart, file.periodEnd)}
      </p>
      <nav className="inspector-steps" aria-label="Verification steps">
        {STEPS.map((name, index) => (
          <button
            key={name}
            type="button"
            aria-current={name === step ? "step" : undefined}
            data-done={done[name] || undefined}
            onClick={() => open(name)}
          >
            <small aria-hidden="true">{done[name] ? "✓" : index + 1}</small>
            {STEP_LABELS[name]}
            {done[name] && <span className="sr-only">, complete</span>}
          </button>
        ))}
      </nav>
      {step === "setup" && (
        <SetupForm
          file={file}
          records={detail.records}
          submitLabel="Save changes"
          onSubmit={async (input) => {
            await updateFile(file.id, input);
            await refresh();
            open("evidence");
          }}
        />
      )}
      {step === "evidence" && (
        <EvidenceStep
          detail={detail}
          checks={checks}
          startRecordId={target.recordId ?? null}
          refresh={refresh}
          onDone={() => open("check")}
        />
      )}
      {step === "check" && (
        <CheckStep
          detail={detail}
          checks={checks}
          startKey={target.inputKey ?? null}
          refresh={refresh}
          goTo={open}
        />
      )}
      {step === "pack" && (
        <PackStep
          detail={detail}
          checks={checks}
          onBack={(inputKey) => open("check", inputKey ? { inputKey } : {})}
        />
      )}
    </InspectorShell>
  );
}
