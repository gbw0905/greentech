import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { canExplain, lcfsCiLimit, type InputCheck } from "../check";
import { MAX_45Z_CI, PROGRAMS, type ProgramId } from "../programs";
import type { InspectorFileDetail, InspectorRecord } from "../contracts";
import {
  explainFinding,
  formatGap,
  documentName,
  formatMonths,
  formatNumber,
  formatSigned,
  monthName,
  statusLabel,
  statusTone,
} from "../format";
import { saveExplanation } from "../store";
import { useDraft } from "../use-draft";
import { Problem } from "./InspectorShell";

type GoTo = (step: "setup" | "evidence" | "pack", show?: { recordId?: string }) => void;

export function CheckStep({
  detail,
  checks,
  refresh,
  goTo,
}: {
  detail: InspectorFileDetail;
  checks: InputCheck[];
  refresh: () => Promise<unknown>;
  goTo: GoTo;
}) {
  const { file } = detail;
  // Problems first; the checklist order is kept within each group.
  const ordered = [...checks].sort((a, b) => Number(a.resolved) - Number(b.resolved));
  const open = checks.filter((check) => !check.resolved).length;
  const comparing = checks.some((check) => check.reported !== null);
  const [selectedKey, setSelectedKey] = useState(ordered[0]?.key ?? "");
  const selected = checks.find((check) => check.key === selectedKey) ?? ordered[0];
  return (
    <>
      <div className="inspector-topbar">
        <p>
          <strong>
            {open === 0
              ? "Every input is supported"
              : `${open} of ${checks.length} inputs need attention`}
          </strong>
        </p>
        <button
          type="button"
          className="inspector-button next"
          aria-haspopup={open > 0 ? "dialog" : undefined}
          onClick={() => goTo("pack")}
        >
          Continue to Verifier pack
        </button>
      </div>
      <div className="inspector-check">
        <section className="inspector-card inspector-table" aria-label="Check results">
          <table>
            <thead>
              <tr>
                <th scope="col">Input</th>
                {comparing && <th scope="col">Reported</th>}
                <th scope="col">From evidence</th>
                {comparing && <th scope="col">Gap</th>}
                <th scope="col">Months</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((check) => (
                <tr key={check.key} data-selected={check.key === selected?.key || undefined}>
                  <th scope="row">
                    <button
                      type="button"
                      aria-pressed={check.key === selected?.key}
                      onClick={() => setSelectedKey(check.key)}
                    >
                      {check.label} <small>{check.unit}</small>
                    </button>
                  </th>
                  {comparing && <td data-label="Reported">{formatNumber(check.reported)}</td>}
                  <td data-label="Evidence">{formatNumber(check.evidence)}</td>
                  {comparing && <td data-label="Gap">{formatGap(check.gapPct)}</td>}
                  <td className="months">
                    {check.months.filter((month) => month.covered).length} of {check.months.length}
                  </td>
                  <td>
                    <span className={`inspector-status ${statusTone(check)}`}>
                      {statusLabel(check)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <div className="inspector-side">
          {selected && (
            <Finding
              key={selected.key}
              detail={detail}
              check={selected}
              refresh={refresh}
              goTo={goTo}
            />
          )}
          {file.reportedCi !== null ? (
            <CiEffect program={file.program} reportedCi={file.reportedCi} checks={checks} />
          ) : PROGRAMS[file.program].ciUnit === null ? null : (
            <p className="inspector-muted">
              Already reported a CI?{" "}
              <button type="button" className="inspector-link" onClick={() => goTo("setup")}>
                Add it in Setup
              </button>{" "}
              to compare it with this evidence.
            </p>
          )}
        </div>
      </div>
    </>
  );
}

/** The figure to look at first for this finding, when one is to blame. */
function culprit(check: InputCheck, records: InspectorRecord[]) {
  const odd = check.months.find((month) => month.unusual)?.month;
  return (
    check.wrongUnitIds[0] ??
    check.duplicateIds[0] ??
    check.overlapIds[0] ??
    check.outsideIds[0] ??
    (odd &&
      records.find(
        (record) => record.periodStart.slice(0, 7) <= odd && record.periodEnd.slice(0, 7) >= odd,
      )?.id) ??
    records[0]?.id
  );
}

function Finding({
  detail,
  check,
  refresh,
  goTo,
}: {
  detail: InspectorFileDetail;
  check: InputCheck;
  refresh: () => Promise<unknown>;
  goTo: GoTo;
}) {
  const fileId = detail.file.id;
  const records = detail.records
    .filter((record) => record.inputKey === check.key)
    .sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const saved = detail.file.explanations[check.key];
  const outdated = saved && !check.explanation && canExplain(check);
  const draft = useDraft(`explain:${fileId}:${check.key}`, () => ({ text: saved?.text ?? "" }));
  const { text } = draft.value;
  const [editing, setEditing] = useState(draft.unsaved);
  const adding = check.status === "no_evidence" || check.status === "months_missing";
  const toFix = adding ? undefined : culprit(check, records);
  const save = useMutation({
    mutationFn: async (value: string) => {
      await saveExplanation(fileId, check.key, value);
      draft.clear();
      await refresh();
      setEditing(false);
    },
  });
  const years = new Set(check.months.map((month) => month.month.slice(0, 4)));
  return (
    <section className="inspector-card inspector-pad">
      <h2>{check.label}</h2>
      <p>{explainFinding(check)}</p>
      {Object.entries(check.duplicateOf).map(([copyId, firstId]) => {
        const copy = records.find((record) => record.id === copyId)!;
        const first = records.find((record) => record.id === firstId)!;
        return (
          <p key={copyId} className="inspector-note">
            {formatMonths(copy.periodStart, copy.periodEnd)}:{" "}
            <strong>{documentName(detail.documents, copy.documentId)}</strong> repeats{" "}
            <strong>{documentName(detail.documents, first.documentId)}</strong>
          </p>
        );
      })}
      <ul className="inspector-months" aria-label="Months with evidence">
        {check.months.map((month) => (
          <li
            key={month.month}
            data-covered={month.covered || undefined}
            data-unusual={month.unusual || undefined}
          >
            {monthName(month.month, years.size > 1)}
            <span className="sr-only">
              {month.unusual ? "unusual" : month.covered ? "covered" : "missing"}
            </span>
          </li>
        ))}
      </ul>
      {check.explanation && !editing && (
        <p className="inspector-quote">
          Your explanation: <q>{check.explanation.text}</q>
        </p>
      )}
      {outdated && !editing && (
        <p className="inspector-note">
          The figures changed after you wrote “{saved.text}”, so it no longer counts. Update it if
          it is still true.
        </p>
      )}
      {editing ? (
        <form
          className="inspector-fields single"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate(text);
          }}
        >
          <label>
            Explanation for the verifier
            <textarea
              required
              rows={4}
              maxLength={1000}
              value={text}
              onChange={(event) => draft.set({ text: event.target.value })}
              placeholder="e.g. The plant was shut for maintenance in September, so no gas was billed."
            />
          </label>
          <button className="inspector-button" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save explanation"}
          </button>
          <button
            type="button"
            className="inspector-button secondary"
            onClick={() => {
              draft.set({ text: saved?.text ?? "" });
              draft.clear();
              setEditing(false);
            }}
          >
            Cancel
          </button>
        </form>
      ) : (
        <div className="inspector-finding-actions">
          {check.status !== "matches" && (
            <button
              type="button"
              className="inspector-button"
              onClick={() => goTo("evidence", toFix ? { recordId: toFix } : {})}
            >
              {adding ? "Add evidence" : "Open evidence"}
            </button>
          )}
          {canExplain(check) && (
            <button
              type="button"
              className="inspector-button secondary"
              onClick={() => setEditing(true)}
            >
              {saved ? "Edit explanation" : "Explain"}
            </button>
          )}
        </div>
      )}
      {save.isError && <Problem error={save.error} />}
      {records.length > 0 && (
        <>
          <h3>
            Figures counted <small>{check.unit}</small>
          </h3>
          <ul className="inspector-counted">
            {records.map((record) => {
              const counted = check.counted[record.id];
              const name = detail.documents.find(({ id }) => id === record.documentId)?.name;
              return (
                <li key={record.id}>
                  <button type="button" onClick={() => goTo("evidence", { recordId: record.id })}>
                    <span>
                      {formatMonths(record.periodStart, record.periodEnd)}
                      <small>{name}</small>
                    </span>
                    <b>{counted === undefined ? "Not counted" : formatNumber(counted)}</b>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function CiEffect({
  program,
  reportedCi,
  checks,
}: {
  program: ProgramId;
  reportedCi: number;
  checks: InputCheck[];
}) {
  const effects = checks.filter((check) => check.ciEffect !== null);
  const unknown = checks.filter((check) => check.status !== "matches" && check.ciEffect === null);
  const total = effects.reduce((sum, check) => sum + check.ciEffect!, 0);
  // Only the LCFS states an error limit for the CI itself.
  const limit = program === "lcfs" ? lcfsCiLimit(reportedCi) : null;
  const incomplete = effects.some((check) => check.issues.some((issue) => issue !== "mismatch"));
  return (
    <section className="inspector-card inspector-pad">
      <h2>Effect on CI</h2>
      <dl className="inspector-effect">
        <div>
          <dt>Reported CI</dt>
          <dd>{reportedCi.toFixed(2)}</dd>
        </div>
        {effects.map((check) => (
          <div key={check.key}>
            <dt>{check.label} gap</dt>
            <dd>{formatSigned(check.ciEffect!)}</dd>
          </div>
        ))}
        {effects.length > 0 && (
          <div className="total">
            <dt>CI from evidence</dt>
            <dd>{(reportedCi + total).toFixed(2)}</dd>
          </div>
        )}
      </dl>
      <p className="inspector-muted">
        {effects.length > 0 && "Estimate. "}In {PROGRAMS[program].ciUnit}.{" "}
        {incomplete && "It will change once the other issues are fixed. "}
        {limit !== null && `The LCFS error limit for this file is ±${limit.toFixed(2)}.`}
        {limit !== null && Math.abs(total) > limit && " These gaps are larger than the limit."}
        {program === "45z" &&
          (reportedCi > MAX_45Z_CI
            ? `This is above ${MAX_45Z_CI}, the most the 45Z credit allows.`
            : `The 45Z credit allows up to ${MAX_45Z_CI}.`)}
        {unknown.length > 0 &&
          ` Not estimated: ${unknown.map((check) => check.label.toLowerCase()).join(", ")}.`}
      </p>
    </section>
  );
}
