import { Pencil } from "lucide-react";
import { useEffect, useRef } from "react";
import type { InputCheck } from "../check";
import type { InspectorFileDetail, InspectorRecord } from "../contracts";
import { formatMonths } from "../format";
import { STAGES } from "../stages";
import { hasDraft } from "../use-draft";

/** The file's figures, one lifecycle stage at a time like the calculator's inventory. */
export function FiguresTable({
  detail,
  checks,
  flags,
  stage,
  onStage,
  onEdit,
}: {
  detail: InspectorFileDetail;
  checks: InputCheck[];
  flags: Map<string, string>;
  /** Position in STAGES. */
  stage: number;
  onStage: (stage: number) => void;
  /** Opens the figure beside its document, ready to change. */
  onEdit: (record: InspectorRecord) => void;
}) {
  const { documents, records } = detail;
  const block = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const { title, keys } = STAGES[stage]!;
  const shown = checks.filter((check) => keys.includes(check.key));

  // On a phone the stages are one row that scrolls sideways.
  useEffect(() => {
    const open = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (open) nav.current!.scrollTo({ left: open.offsetLeft - 12 });
  }, [stage]);

  function show(next: number) {
    onStage(next);
    // After a long stage the next one would otherwise open above the screen.
    if (block.current!.getBoundingClientRect().top < 0) block.current!.scrollIntoView();
  }

  return (
    <div className="inspector-lifecycle" ref={block}>
      <aside className="inspector-stages">
        <h2>Lifecycle inventory</h2>
        <nav aria-label="Lifecycle stages" ref={nav}>
          {STAGES.map((each, index) => {
            const flagged = records.some(
              ({ id, inputKey }) => each.keys.includes(inputKey) && flags.has(id),
            );
            return (
              <button
                key={each.title}
                type="button"
                aria-current={index === stage ? "step" : undefined}
                data-flagged={flagged || undefined}
                onClick={() => show(index)}
              >
                <span aria-hidden="true">{index + 1}</span>
                {each.title}
                {flagged && <span className="sr-only">, needs attention</span>}
              </button>
            );
          })}
        </nav>
      </aside>
      <div className="inspector-stage">
        <p className="inspector-muted" aria-live="polite">
          Step {stage + 1} of {STAGES.length} · {title}
        </p>
        {shown.length ? (
          table()
        ) : (
          <div className="inspector-card inspector-empty">
            <strong>Nothing to prove in this stage</strong>
            <p>Inspector needs no documents for {title.toLowerCase()} in this file.</p>
          </div>
        )}
        <div className="inspector-stage-actions">
          <button
            type="button"
            className="inspector-button secondary"
            disabled={stage === 0}
            onClick={() => show(stage - 1)}
          >
            <span aria-hidden="true">←</span> Previous
          </button>
          <button
            type="button"
            className="inspector-button"
            disabled={stage === STAGES.length - 1}
            onClick={() => show(stage + 1)}
          >
            Next <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </div>
  );

  function table() {
    return (
      <section className="inspector-card inspector-figures inspector-table" aria-label={title}>
        <table>
          <thead>
            <tr>
              <th scope="col">Document and printed line</th>
              <th scope="col">Amount</th>
              <th scope="col">Period</th>
              <th scope="col">
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          {shown.map((check) => {
            const rows = records
              .filter((record) => record.inputKey === check.key)
              .sort((a, b) => a.periodStart.localeCompare(b.periodStart));
            return (
              <tbody key={check.key}>
                <tr className="group">
                  <th colSpan={4} scope="rowgroup">
                    {check.label}
                    <small>
                      {rows.length
                        ? `${rows.length} ${rows.length === 1 ? "figure" : "figures"}`
                        : "No figures yet"}
                    </small>
                  </th>
                </tr>
                {rows.map((record) => {
                  const index = documents.findIndex(({ id }) => id === record.documentId);
                  const flag = flags.get(record.id);
                  return (
                    <tr key={record.id}>
                      <th scope="row">
                        {index + 1}. {documents[index]?.name}
                        {flag && <span className="inspector-status bad">{flag}</span>}
                        {record.sourceText && (
                          <small title={record.sourceText}>{record.sourceText}</small>
                        )}
                      </th>
                      <td>
                        <strong>
                          {record.amount.toLocaleString("en-US", { maximumFractionDigits: 6 })}
                        </strong>{" "}
                        {record.unit}
                      </td>
                      <td>{formatMonths(record.periodStart, record.periodEnd)}</td>
                      <td>
                        <button
                          type="button"
                          className="inspector-button secondary inspector-edit"
                          aria-label={`Edit ${check.label}, ${record.amount} ${record.unit}`}
                          onClick={() => onEdit(record)}
                        >
                          <Pencil size={14} aria-hidden="true" />
                          {hasDraft(`${record.documentId}:${record.id}`) ? "Finish edit" : "Edit"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </section>
    );
  }
}
