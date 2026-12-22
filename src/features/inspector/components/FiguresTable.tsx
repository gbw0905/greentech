import { Pencil } from "lucide-react";
import type { InputCheck } from "../check";
import type { InspectorFileDetail, InspectorRecord } from "../contracts";
import { formatMonths } from "../format";
import { hasDraft } from "../use-draft";

/** Every figure in the file, grouped by the input it supports. */
export function FiguresTable({
  detail,
  checks,
  flags,
  onEdit,
}: {
  detail: InspectorFileDetail;
  checks: InputCheck[];
  flags: Map<string, string>;
  /** Opens the figure beside its document, ready to change. */
  onEdit: (record: InspectorRecord) => void;
}) {
  const { documents, records } = detail;
  return (
    <section className="inspector-card inspector-figures inspector-table" aria-label="All figures">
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
        {checks.map((check) => {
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
