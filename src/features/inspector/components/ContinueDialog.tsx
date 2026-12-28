import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { canExplain, mustSettle, summarize, type InputCheck } from "../check";
import type { InspectorFileDetail } from "../contracts";
import { explainFinding } from "../format";
import { saveExplanation } from "../store";
import { clearDraft, readDraft, useDraft } from "../use-draft";
import { Problem } from "./InspectorShell";

/** Asks about the open issues on the way to the Excel file: explain them, or go on without. */
export function ContinueDialog({
  detail,
  checks,
  refresh,
  onClose,
  onContinue,
}: {
  detail: InspectorFileDetail;
  checks: InputCheck[];
  refresh: () => Promise<unknown>;
  onClose: () => void;
  onContinue: () => void;
}) {
  const { id: fileId, explanations } = detail.file;
  const { open } = summarize(checks);
  const dialog = useRef<HTMLDialogElement>(null);
  const draft = useDraft<Record<string, string>>(`continue:${fileId}`, () => ({}));
  const explainKey = (key: string) => `explain:${fileId}:${key}`;
  // Starts from what was typed or saved in Check, so nobody writes it twice.
  const textFor = (key: string) =>
    draft.value[key] ??
    readDraft<{ text: string }>(explainKey(key))?.text ??
    explanations[key]?.text ??
    "";
  const written = open.filter((check) => canExplain(check) && textFor(check.key).trim());
  const unsettled = open.filter((check) => mustSettle(check));
  const settled = unsettled.every((check) => written.includes(check));

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const save = useMutation({
    mutationFn: async () => {
      try {
        for (const { key } of written) {
          await saveExplanation(fileId, key, textFor(key));
          clearDraft(explainKey(key));
        }
      } finally {
        await refresh();
      }
      draft.clear();
      onContinue();
    },
  });

  return (
    <dialog
      ref={dialog}
      className="inspector-dialog wide"
      aria-labelledby="inspector-continue-title"
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <h2 id="inspector-continue-title">
          {open.length === 1 ? "1 input needs" : `${open.length} inputs need`} attention
        </h2>
        <p className="inspector-muted">
          {unsettled.length
            ? "The total may be wrong where marked. Fix or explain those before you continue."
            : "Add an explanation for the verifier, or continue without one. Without it, the Excel file is marked as a draft."}
        </p>
        {open.map((check) => (
          <div key={check.key} className="inspector-open-issue">
            <strong id={`inspector-issue-${check.key}`}>{check.label}</strong>
            {mustSettle(check) && <span className="inspector-status bad">Total may be wrong</span>}
            <p id={`inspector-finding-${check.key}`}>{explainFinding(check)}</p>
            {canExplain(check) && (
              <textarea
                rows={2}
                maxLength={1000}
                aria-labelledby={`inspector-issue-${check.key}`}
                aria-describedby={`inspector-finding-${check.key}`}
                value={textFor(check.key)}
                onChange={(event) => draft.set({ [check.key]: event.target.value })}
                placeholder={
                  check.status === "months_missing"
                    ? "e.g. The plant was shut for maintenance that month."
                    : "Explanation for the verifier"
                }
              />
            )}
          </div>
        ))}
        {save.isError && <Problem error={save.error} />}
        <div className="inspector-dialog-actions">
          <button
            type="button"
            className="inspector-button secondary"
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          {!unsettled.length && (
            <button
              type="button"
              className="inspector-button secondary"
              disabled={save.isPending}
              onClick={onContinue}
            >
              Continue without explaining
            </button>
          )}
          <button
            className="inspector-button"
            disabled={save.isPending || !written.length || !settled}
          >
            {save.isPending ? "Saving…" : "Save and continue"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
