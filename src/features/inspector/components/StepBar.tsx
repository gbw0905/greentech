import { blockedBy, STEP_LABELS, STEPS, type Step } from "../steps";

/** The calculator's step bar. A step opens once every step before it is finished. */
export function StepBar({
  step,
  finished,
  hasOpenIssues = false,
  onOpen,
}: {
  step: Step;
  finished: readonly Step[];
  /** Check can be passed with these, but it is not complete. */
  hasOpenIssues?: boolean;
  onOpen: (step: Step) => void;
}) {
  return (
    <nav className="inspector-steps" aria-label="Verification steps">
      {STEPS.map((name, index) => {
        const blocker = blockedBy(name, finished);
        const done = finished.includes(name) && !(name === "check" && hasOpenIssues);
        return (
          <button
            key={name}
            type="button"
            aria-current={name === step ? "step" : undefined}
            data-done={done || undefined}
            disabled={blocker !== undefined}
            title={blocker && `Finish ${STEP_LABELS[blocker]} first`}
            onClick={() => onOpen(name)}
          >
            <small aria-hidden="true">{done ? "✓" : index + 1}</small>
            {STEP_LABELS[name]}
            {done && <span className="sr-only">, complete</span>}
          </button>
        );
      })}
    </nav>
  );
}
