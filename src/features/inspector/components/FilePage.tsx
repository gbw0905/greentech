import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { checkFile, summarize } from "../check";
import { checklistFor, pathwayLabel } from "../checklist";
import { formatPeriod } from "../format";
import { PROGRAMS } from "../programs";
import { getFile, updateFile } from "../store";
import { CheckStep } from "./CheckStep";
import { ContinueDialog } from "./ContinueDialog";
import { EvidenceStep } from "./EvidenceStep";
import { InspectorShell, Problem } from "./InspectorShell";
import { PackStep } from "./PackStep";
import { SetupForm } from "./SetupForm";
import { PageSkeleton } from "./Skeleton";
import { StepBar } from "./StepBar";
import { blockedBy, finishedSteps, type Step } from "../steps";

export function FilePage({
  fileId,
  step,
  goTo,
}: {
  fileId: string;
  step: Step;
  goTo: (step: Step, replace?: boolean) => void;
}) {
  /** What the last step asked the next one to show. */
  const [target, setTarget] = useState<{ recordId?: string }>({});
  const open = (next: Step, show: typeof target = {}) => {
    setTarget(show);
    goTo(next);
  };
  const [asking, setAsking] = useState(false);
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

  const finished = detail ? finishedSteps(detail, checks) : [];
  // A saved link or the back button can ask for a step that is still closed.
  const blocker = detail && blockedBy(step, finished);
  useEffect(() => {
    if (blocker) goTo(blocker, true);
  }, [blocker, goTo]);

  if (!detail || blocker)
    return (
      <InspectorShell>
        {query.isError ? (
          <Problem error={query.error} retry={() => void query.refetch()} />
        ) : (
          <PageSkeleton />
        )}
      </InspectorShell>
    );

  const { file } = detail;
  const hasOpenIssues = summarize(checks).open.length > 0;
  const openStep: typeof open = (next, show) => {
    if (next === "pack" && step !== "pack" && hasOpenIssues) setAsking(true);
    else open(next, show);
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
      <StepBar step={step} finished={finished} hasOpenIssues={hasOpenIssues} onOpen={openStep} />
      {asking && (
        <ContinueDialog
          detail={detail}
          checks={checks}
          refresh={refresh}
          onClose={() => setAsking(false)}
          onContinue={() => {
            setAsking(false);
            open("pack");
          }}
        />
      )}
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
        <CheckStep detail={detail} checks={checks} refresh={refresh} goTo={openStep} />
      )}
      {step === "pack" && <PackStep detail={detail} checks={checks} onBack={() => open("check")} />}
    </InspectorShell>
  );
}
