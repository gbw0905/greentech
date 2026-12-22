import { useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { unitsFor } from "@/features/inspector/checklist";
import { recordInputSchema, type InspectorRecord } from "@/features/inspector/contracts";
import { formatMonths, parseNumber } from "@/features/inspector/format";
import type { AddedFile, FillRequest } from "./FillDialog";
import {
  checklistOf,
  needsHeatingValue,
  periodOf,
  periodProblem,
  reviewFigures,
  spanOf,
  stillNeeded,
  type FieldKey,
  type Period,
  type Proposal,
  type Review,
} from "./values";

type FilledKey = FieldKey | "lhv";
export interface FilledValues {
  values: Partial<Record<FilledKey, number>>;
  /** Kept with the plant, so the form can say where a value came from. */
  sources: Partial<Record<FilledKey, { value: number; files: string[]; period: string }>>;
}

const MANUAL = "manual";
const show = (value: number) => value.toLocaleString("en-US", { maximumSignificantDigits: 10 });
const typed = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export function FillReview({
  request,
  records,
  setRecords,
  names,
  failed,
  onBack,
  onUse,
}: {
  request: FillRequest;
  records: InspectorRecord[];
  setRecords: Dispatch<SetStateAction<InspectorRecord[]>>;
  names: Map<string, string>;
  failed: AddedFile[];
  onBack: () => void;
  onUse: (filled: FilledValues) => Promise<boolean>;
}) {
  const { pathwayId, form } = request;
  const [chosenPeriod, setPeriod] = useState<Period | null>(null);
  const [choices, setChoices] = useState<Record<string, boolean>>({});
  const [unticked, setUnticked] = useState<Partial<Record<FieldKey, boolean>>>({});
  /** A value typed here holds only while the figures behind it stay the same. */
  const [edits, setEdits] = useState<
    Partial<Record<FieldKey, { base: number | null; text: string }>>
  >({});
  const [heatingText, setHeatingText] = useState("");
  /** Both belong to one opening of the dialog, so opening it again starts clean. */
  const [askingId, setAskingId] = useState<number | null>(null);
  const [staleId, setStaleId] = useState<number | null>(null);
  const asking = askingId === request.id;
  const stale = staleId === request.id;

  const askHeating = needsHeatingValue(pathwayId) && !typed(form["lhv"]);
  const heating = parseNumber(heatingText);
  const lhv = askHeating && heating !== null && heating > 0 ? heating : null;
  const period = chosenPeriod ?? periodOf(pathwayId, records) ?? { start: "", end: "" };
  const wrongPeriod = periodProblem(period);
  const review: Review | null = wrongPeriod
    ? null
    : reviewFigures({
        pathwayId,
        records,
        period,
        form: lhv === null ? form : { ...form, lhv },
        choices,
      });

  const counts = (id: string) =>
    !review?.outside.has(id) && (choices[id] ?? !review?.leftOut.has(id));

  const rows = (review?.proposals ?? []).map((proposal) => {
    const { field, value } = proposal;
    const edit = edits[field];
    const live = edit && edit.base === value ? edit : null;
    const amount = live ? parseNumber(live.text) : value;
    const wrong =
      amount !== null && (Number.isNaN(amount) || amount < 0 || (field === "volume" && !amount));
    const current = form[field];
    return {
      proposal,
      text: live ? live.text : value === null ? "" : show(value),
      edited: live !== null,
      amount,
      wrong,
      ticked: amount !== null && !unticked[field],
      replaces: typed(current) && current !== amount ? current : null,
    };
  });
  const using = rows.filter(({ ticked }) => ticked);
  const values: FilledValues["values"] = Object.fromEntries([
    ...(lhv === null ? [] : [["lhv", lhv]]),
    ...using.filter(({ wrong }) => !wrong).map(({ proposal, amount }) => [proposal.field, amount]),
  ]);
  const replacing = using.filter(({ replaces }) => replaces !== null);
  const needed = stillNeeded(pathwayId, form, values);

  const change = (act: () => void) => {
    setAskingId(null);
    setStaleId(null);
    act();
  };

  async function use() {
    if (replacing.length && !asking) return setAskingId(request.id);
    const covers = formatMonths(period.start, period.end);
    const sources: FilledValues["sources"] = {};
    for (const { proposal, amount, edited } of using) {
      const counted = proposal.records.filter(({ id }) => counts(id));
      const files = new Set(counted.flatMap(({ documentId }) => names.get(documentId) ?? []));
      const scaled = amount === proposal.fullYear?.value;
      const how = scaled ? ", scaled to a full year" : edited ? ", edited" : "";
      sources[proposal.field] = { value: amount!, files: [...files], period: covers + how };
    }
    if (!(await onUse({ values, sources }))) {
      setAskingId(null);
      setStaleId(request.id);
    }
  }

  return (
    <>
      <div className="fill-body">
        {failed.length > 0 && (
          <p className="inspector-note">
            Not read: {failed.map(({ file }) => file.name).join(", ")}. Go back to try again.
          </p>
        )}
        <fieldset className="fill-period">
          <legend>Period of these records</legend>
          <label>
            From
            <input
              type="date"
              value={period.start}
              onChange={({ target }) => change(() => setPeriod({ ...period, start: target.value }))}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={period.end}
              onChange={({ target }) => change(() => setPeriod({ ...period, end: target.value }))}
            />
          </label>
        </fieldset>
        {wrongPeriod && (
          <p className="inspector-problem" role="alert">
            {wrongPeriod}
          </p>
        )}
        {review && !review.hasProduction && (
          <AddProduction
            pathwayId={pathwayId}
            span={spanOf(records) ?? period}
            onAdd={(record) => change(() => setRecords((current) => [...current, record]))}
          />
        )}
        {askHeating && (
          <label className="fill-ask">
            <strong>Fuel lower heating value (MJ/kg)</strong>
            <span>Measured for your fuel. The inputs per MJ need it.</span>
            <input
              inputMode="decimal"
              value={heatingText}
              onChange={({ target }) => change(() => setHeatingText(target.value))}
            />
          </label>
        )}
        {rows.length > 0 && (
          <table className="fill-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Use</span>
                </th>
                <th scope="col">Input</th>
                <th scope="col">Value</th>
              </tr>
            </thead>
            {rows.map((row) => (
              <Row
                key={row.proposal.field}
                {...row}
                review={review!}
                names={names}
                counts={counts}
                onTick={(ticked) =>
                  change(() =>
                    setUnticked((current) => ({ ...current, [row.proposal.field]: !ticked })),
                  )
                }
                onEdit={(text) =>
                  change(() => {
                    const { field, value } = row.proposal;
                    setEdits((current) => ({
                      ...current,
                      [field]: text === null ? undefined : { base: value, text },
                    }));
                    setUnticked((current) => ({ ...current, [field]: false }));
                  })
                }
                onCount={(id, on) =>
                  change(() => setChoices((current) => ({ ...current, [id]: on })))
                }
                onAmount={(id, amount) =>
                  change(() =>
                    setRecords((current) =>
                      current.map((record) =>
                        record.id === id ? { ...record, amount, edited: true } : record,
                      ),
                    ),
                  )
                }
              />
            ))}
          </table>
        )}
        {review && needed.length > 0 && (
          <div className="fill-list">
            <h3>Still needed</h3>
            <p>Enter these in the form yourself.</p>
            <ul>
              {needed.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        )}
        {review && review.unused.length > 0 && (
          <div className="fill-list">
            <h3>Found, not filled</h3>
            <p>These need an emission factor or other detail that bills do not show.</p>
            <ul>
              {review.unused.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <footer>
        {(asking || stale) && (
          <p className="fill-warning" role="alert">
            {stale
              ? "The form changed while this was open. Close this and open it again."
              : `This replaces ${replacing.length === 1 ? "a value" : `${replacing.length} values`} already in the form: ${replacing.map(({ proposal }) => proposal.label.toLowerCase()).join(", ")}.`}
          </p>
        )}
        {!asking && request.example && (
          <p className="fill-warning">
            The form holds example values. Any you do not fill here stay in it.
          </p>
        )}
        <button
          type="button"
          className="inspector-button secondary"
          onClick={() => (asking ? setAskingId(null) : onBack())}
        >
          {asking ? "Go back" : "Add more files"}
        </button>
        <button
          type="button"
          className="inspector-button"
          disabled={!using.length || using.some(({ wrong }) => wrong)}
          onClick={() => void use()}
        >
          {asking ? "Replace and use" : `Use these values (${using.length})`}
        </button>
      </footer>
    </>
  );
}

function Row({
  proposal,
  text,
  edited,
  wrong,
  amount,
  ticked,
  replaces,
  review,
  names,
  counts,
  onTick,
  onEdit,
  onCount,
  onAmount,
}: {
  proposal: Proposal;
  text: string;
  edited: boolean;
  wrong: boolean;
  amount: number | null;
  ticked: boolean;
  replaces: number | null;
  review: Review;
  names: Map<string, string>;
  counts: (id: string) => boolean;
  onTick: (ticked: boolean) => void;
  onEdit: (text: string | null) => void;
  onCount: (id: string, on: boolean) => void;
  onAmount: (id: string, amount: number) => void;
}) {
  const { field, label, unit, notes, fullYear, records } = proposal;
  const files = [
    ...new Set(records.map(({ documentId }) => names.get(documentId) ?? "Entered by you")),
  ];
  const sorted = [...records].sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const left = records.filter(({ id }) => !counts(id));
  const reasons = [
    ...new Set(
      left.map(({ id }) =>
        review.outside.has(id) ? "outside the period" : review.leftOut.get(id)?.toLowerCase(),
      ),
    ),
  ].filter(Boolean);
  return (
    <tbody data-off={!ticked || undefined}>
      <tr>
        <td>
          <input
            type="checkbox"
            aria-label={`Use ${label}`}
            checked={ticked}
            disabled={amount === null}
            onChange={(event) => onTick(event.target.checked)}
          />
        </td>
        <th scope="row">
          {label}
          <small className="fill-from">{files.join(", ")}</small>
          {notes.length > 0 && <small className="fill-notes">{notes.join(" ")}</small>}
          {left.length > 0 && (
            <small className="fill-notes">
              {left.length} {left.length === 1 ? "figure" : "figures"} left out
              {reasons.length > 0 && `: ${reasons.join(", ")}`}.
            </small>
          )}
          {replaces !== null && ticked && (
            <small className="fill-notes">Replaces {show(replaces)} in the form.</small>
          )}
        </th>
        <td>
          <input
            inputMode="decimal"
            aria-label={`${label}, ${unit}`}
            aria-invalid={wrong || undefined}
            value={text}
            placeholder={field === "volume" ? "Full year" : "None"}
            onChange={(event) => onEdit(event.target.value)}
          />
          <small>{unit}</small>
          {wrong && (
            <small className="fill-bad">
              {field === "volume" ? "Enter a number above 0." : "Enter 0 or more."}
            </small>
          )}
          {edited && (
            <button type="button" className="inspector-link" onClick={() => onEdit(null)}>
              Undo edit
            </button>
          )}
          {fullYear && !edited && (
            <button
              type="button"
              className="inspector-link"
              onClick={() => onEdit(show(fullYear.value))}
            >
              Scale to a full year: {show(fullYear.value)}
            </button>
          )}
        </td>
      </tr>
      <tr className="fill-figures">
        <td colSpan={3}>
          <details>
            <summary>
              {records.length} original {records.length === 1 ? "figure" : "figures"}
            </summary>
            <ul>
              {sorted.map((record) => {
                const outside = review.outside.has(record.id);
                const flag = outside ? "Outside period" : review.leftOut.get(record.id);
                const on = counts(record.id);
                const where = names.get(record.documentId) ?? "Entered by you";
                return (
                  <li key={record.id} data-off={!on || undefined}>
                    <label className="fill-check">
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={outside}
                        onChange={(event) => onCount(record.id, event.target.checked)}
                      />
                      <span>
                        {formatMonths(record.periodStart, record.periodEnd)}
                        {flag && <span className="inspector-status warn">{flag}</span>}
                        <small title={record.sourceText || undefined}>
                          {[where, record.location].filter(Boolean).join(", ")}
                          {record.sourceText && `: “${record.sourceText}”`}
                        </small>
                      </span>
                    </label>
                    <Amount record={record} onAmount={onAmount} />
                  </li>
                );
              })}
            </ul>
          </details>
        </td>
      </tr>
    </tbody>
  );
}

/** The amount as printed, which a member can put right when AI misread a digit. */
function Amount({
  record,
  onAmount,
}: {
  record: InspectorRecord;
  onAmount: (id: string, amount: number) => void;
}) {
  const printed = record.amount.toLocaleString("en-US", { maximumFractionDigits: 6 });
  const [text, setText] = useState(printed);
  const amount = parseNumber(text);
  const wrong = amount === null || Number.isNaN(amount);
  return (
    <span className="fill-amount">
      <input
        inputMode="decimal"
        aria-label={`Amount for ${formatMonths(record.periodStart, record.periodEnd)}, ${record.unit}`}
        aria-invalid={wrong || undefined}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          const next = parseNumber(event.target.value);
          if (next !== null && !Number.isNaN(next)) onAmount(record.id, next);
        }}
        onBlur={() => wrong && setText(printed)}
      />
      <small>{record.unit}</small>
    </span>
  );
}

/** Without production nothing can be worked out per MJ, so it is asked for first. */
function AddProduction({
  pathwayId,
  span,
  onAdd,
}: {
  pathwayId: string;
  span: Period;
  onAdd: (record: InspectorRecord) => void;
}) {
  const fuel = checklistOf(pathwayId)[0]!;
  const [problem, setProblem] = useState("");
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "");
    const amount = parseNumber(text("amount"));
    const parsed = recordInputSchema.safeParse({
      inputKey: fuel.key,
      amount,
      unit: text("unit"),
      periodStart: text("start"),
      periodEnd: text("end"),
      location: "",
    });
    if (amount === null || !(amount > 0)) return setProblem("Enter an amount above 0.");
    if (!parsed.success) return setProblem("Check the dates.");
    onAdd({
      ...parsed.data,
      id: crypto.randomUUID(),
      documentId: MANUAL,
      sourceText: "",
      origin: "manual",
    });
  }
  return (
    <form className="fill-ask" onSubmit={add} noValidate>
      <strong>How much fuel was made in this period?</strong>
      <span>
        No production record was found. The other inputs are per MJ of fuel, so this comes first.
      </span>
      <div className="fill-production">
        <label>
          {fuel.label}
          <input name="amount" inputMode="decimal" />
        </label>
        <label>
          Unit
          <select name="unit">
            {unitsFor(fuel.kind).map((unit) => (
              <option key={unit}>{unit}</option>
            ))}
          </select>
        </label>
        <label>
          From
          <input name="start" type="date" defaultValue={span.start} />
        </label>
        <label>
          To
          <input name="end" type="date" defaultValue={span.end} />
        </label>
        <button className="inspector-button">Add</button>
      </div>
      {problem && (
        <small className="fill-bad" role="alert">
          {problem}
        </small>
      )}
    </form>
  );
}
