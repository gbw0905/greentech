import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuthSession } from "@/features/auth/hooks/useAuthSession";
import { checklistFor, keepsMeaning, pathwayLabel, unitsFor } from "../checklist";
import {
  fileInputSchema,
  type FileInput,
  type InspectorFile,
  type InspectorRecord,
  type ReportedInput,
} from "../contracts";
import { formatDate, parseNumber } from "../format";
import { pathwayById } from "../pathways";
import { PROGRAM_IDS, programOf, PROGRAMS, type ProgramId } from "../programs";
import { useDraft } from "../use-draft";
import { blankInputs, inputsFromCalculation, type CivantaCalculation } from "../from-calculation";
import { Problem } from "./InspectorShell";
import { PathwayFlow } from "./PathwayFlow";

interface CalculationSummary {
  id: string;
  plant_name: string;
  pathway_id: string;
  ci: number;
  created_at: string;
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw new Error("Your CIVanta calculations could not be loaded.");
  return (await response.json()) as T;
}

type Row = { key: string; reported: string; unit: string; ciShare: number | null };
interface SetupValues {
  plantName: string;
  /** False until a new file's pathway has been chosen; `pathwayId` is only a placeholder then. */
  picked: boolean;
  pathwayId: string;
  program: ProgramId;
  periodStart: string;
  periodEnd: string;
  reportedCi: string;
  ciSource: FileInput["ciSource"];
  rows: Row[];
}
const toRows = (inputs: ReportedInput[], file: Pick<SetupValues, "pathwayId" | "program">): Row[] =>
  blankInputs(file).map((blank) => {
    const input = inputs.find((entry) => entry.key === blank.key) ?? blank;
    return {
      ...input,
      reported:
        input.reported === null
          ? ""
          : input.reported.toLocaleString("en-US", { maximumFractionDigits: 4 }),
    };
  });

export function SetupForm({
  file,
  name,
  records = [],
  calculationId: initialCalculation,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  file?: InspectorFile;
  /** The name typed for a new file. It is asked once, so a saved file does not ask again. */
  name?: string | undefined;
  /** The figures already in the file. */
  records?: InspectorRecord[];
  calculationId?: string | undefined;
  submitLabel: string;
  onSubmit: (input: FileInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const { signedIn } = useAuthSession();
  const lastYear = new Date().getUTCFullYear() - 1;
  const form = useDraft<SetupValues>(
    file ? `setup:${file.id}` : initialCalculation ? null : "setup:new",
    () => ({
      plantName: file?.plantName ?? "",
      picked: file !== undefined,
      pathwayId: file?.pathwayId ?? "ethanol-corn",
      program: file?.program ?? "lcfs",
      periodStart: file?.periodStart ?? `${lastYear}-01-01`,
      periodEnd: file?.periodEnd ?? `${lastYear}-12-31`,
      reportedCi: file?.reportedCi?.toString() ?? "",
      ciSource: file?.ciSource ?? "program",
      rows: toRows(file?.inputs ?? [], {
        pathwayId: file?.pathwayId ?? "ethanol-corn",
        program: file?.program ?? "lcfs",
      }),
    }),
  );
  const {
    plantName,
    picked,
    pathwayId,
    program,
    periodStart,
    periodEnd,
    reportedCi,
    ciSource,
    rows,
  } = form.value;
  const { ciUnit, model, acceptsCivantaCi } = programOf(program);
  const [calculationId, setCalculationId] = useState(initialCalculation ?? "");
  const [invalid, setInvalid] = useState("");
  /** The pathway whose chart was left for another branch; confirming one ends that. */
  const [browsedFrom, setBrowsedFrom] = useState<string | null>();
  const confirmed = picked ? pathwayId : null;
  const unfinished = browsedFrom === confirmed;
  /** Undefined until the member opens or closes the amounts; until then, filled-in ones show. */
  const [amountsShown, setAmountsShown] = useState<boolean>();
  const filled = rows.filter((row) => row.reported.trim() !== "").length;
  const amountsOpen = amountsShown ?? filled > 0;
  const checklist = checklistFor({ pathwayId, program });
  const savedChecklist = file && checklistFor(file);
  /** Figures that the chosen pathway or program has no place for. */
  const lost = savedChecklist
    ? records.filter((record) => !keepsMeaning(record.inputKey, savedChecklist, checklist)).length
    : 0;

  function changeCoverage(change: Partial<Pick<SetupValues, "pathwayId" | "program">>) {
    // Amounts copied from CIVanta belong to the pathway they were calculated for.
    const dropCopied = change.pathwayId !== undefined && calculationId !== "";
    if (dropCopied) setCalculationId("");
    form.set((current) => {
      const next = { pathwayId: current.pathwayId, program: current.program, ...change };
      const before = checklistFor(current);
      const after = checklistFor(next);
      const to = programOf(next.program);
      const otherBasis =
        to.ciUnit !== programOf(current.program).ciUnit ||
        (current.ciSource === "civanta" && !to.acceptsCivantaCi);
      // Another pathway has another CI, and another program may state it differently.
      const keepsCi = change.pathwayId === undefined && !otherBasis;
      const kept = new Map(
        current.rows
          .filter((row) => !dropCopied && keepsMeaning(row.key, before, after))
          .map((row) => [row.key, keepsCi ? row : { ...row, ciShare: null }]),
      );
      return {
        ...next,
        picked: current.picked || change.pathwayId !== undefined,
        rows: toRows([], next).map((row) => kept.get(row.key) ?? row),
        ...(keepsCi ? {} : { reportedCi: "", ciSource: "program" as const }),
      };
    });
  }

  const calculations = useQuery({
    queryKey: ["inspector-calculations"],
    queryFn: () =>
      getJson<{ calculations: CalculationSummary[] }>("/api/civanta-calculations?limit=500"),
    enabled: signedIn,
  });
  const choices = calculations.data?.calculations.filter((c) => c.pathway_id === pathwayId) ?? [];
  const calculation = useQuery({
    queryKey: ["inspector-calculation", calculationId],
    queryFn: () =>
      getJson<CivantaCalculation>(
        `/api/civanta-calculations?id=${encodeURIComponent(calculationId)}`,
      ),
    enabled: signedIn && calculationId !== "",
  });

  const copied = calculation.data;
  const setForm = useRef(form.set);
  useEffect(() => {
    if (!copied || !pathwayById(copied.pathway_id)) return;
    setForm.current((current) => {
      const next = { pathwayId: copied.pathway_id, program: current.program };
      const usable = programOf(current.program).acceptsCivantaCi;
      return {
        ...next,
        picked: true,
        plantName: current.plantName || copied.plant_name,
        reportedCi: usable ? String(Number(Number(copied.ci).toFixed(3))) : "",
        ciSource: usable ? "civanta" : "program",
        rows: toRows(inputsFromCalculation(copied, current.program), next),
      };
    });
  }, [copied]);

  const save = useMutation({
    mutationFn: async (input: FileInput) => {
      await onSubmit(input);
      form.clear();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setInvalid("");
    if (!picked) return setInvalid("Choose a fuel, feedstock and technology first.");
    if (unfinished) return setInvalid("Choose a technology to finish the pathway you opened.");
    const ci = parseNumber(reportedCi);
    if (Number.isNaN(ci)) return setInvalid("Enter the reported CI as a number.");
    const bad = rows.find((row) => {
      const value = parseNumber(row.reported);
      return value !== null && !(value >= 0);
    });
    if (bad) {
      setAmountsShown(true);
      return setInvalid(
        `Enter a number for ${checklist.find((item) => item.key === bad.key)!.label.toLowerCase()}.`,
      );
    }
    const parsed = fileInputSchema.safeParse({
      plantName: name ?? plantName,
      program,
      pathwayId,
      periodStart,
      periodEnd,
      reportedCi: ci,
      ciSource,
      inputs: rows.map((row) => ({ ...row, reported: parseNumber(row.reported) })),
    });
    if (!parsed.success) return setInvalid(parsed.error.issues[0]!.message);
    save.mutate(parsed.data);
  }

  const setRow = (key: string, change: Partial<Row>) => {
    setAmountsShown(true); // Clearing the last value must not close the box being typed in.
    form.set((current) => ({
      rows: current.rows.map((row) => (row.key === key ? { ...row, ...change } : row)),
    }));
  };

  return (
    <form className="inspector-setup" onSubmit={submit}>
      <div className="inspector-topbar">
        {file && form.unsaved && <p className="inspector-muted">Changes not saved yet.</p>}
        {onCancel && (
          <button
            type="button"
            className="inspector-button secondary"
            onClick={() => {
              form.clear();
              onCancel();
            }}
          >
            Cancel
          </button>
        )}
        <button
          className="inspector-button next"
          disabled={save.isPending || calculation.isLoading}
        >
          {save.isPending ? "Saving…" : submitLabel}
        </button>
      </div>
      {invalid && <Problem error={new Error(invalid)} />}
      {save.isError && <Problem error={save.error} />}
      <section className="inspector-card inspector-pad">
        <h2>What this file covers</h2>
        <p className="inspector-muted">Your evidence is checked against these dates.</p>
        <div className="inspector-fields inspector-cover">
          {name === undefined && !file && (
            <label>
              Plant
              <input
                required
                maxLength={120}
                value={plantName}
                onChange={(event) => form.set({ plantName: event.target.value })}
                placeholder="e.g. Prairie Ethanol"
              />
            </label>
          )}
          <label>
            Program
            <select
              value={program}
              onChange={(event) => changeCoverage({ program: event.target.value as ProgramId })}
            >
              {PROGRAM_IDS.map((id) => (
                <option key={id} value={id}>
                  {PROGRAMS[id].label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Period start
            <input
              type="date"
              required
              value={periodStart}
              onChange={(event) => form.set({ periodStart: event.target.value })}
            />
          </label>
          <label>
            Period end
            <input
              type="date"
              required
              value={periodEnd}
              onChange={(event) => form.set({ periodEnd: event.target.value })}
            />
          </label>
        </div>
      </section>

      <section className="inspector-card inspector-studio">
        <h2>Build your production pathway</h2>
        <PathwayFlow
          pathwayId={confirmed}
          onBrowse={() => setBrowsedFrom(confirmed)}
          onConfirm={(id) => {
            setBrowsedFrom(undefined);
            setInvalid("");
            if (id !== confirmed) changeCoverage({ pathwayId: id });
          }}
        />
        {picked && unfinished && (
          <p className="inspector-note" role="status">
            Choose a technology to change the pathway. Until then it stays {pathwayLabel(pathwayId)}
            .
          </p>
        )}
        {lost > 0 && (
          <p className="inspector-note" role="status">
            {lost === 1 ? "1 figure in this file does" : `${lost} figures in this file do`} not fit
            this choice and will be removed when you save. The documents stay, so you can scan them
            again.
          </p>
        )}
      </section>

      {picked && (
        <>
          <section className="inspector-card inspector-pad">
            <h2>{ciUnit ? "Reported CI" : "Start from CIVanta"}</h2>
            <p className="inspector-muted">
              {ciUnit
                ? "Optional. Check then shows where the evidence differs from what you reported."
                : `${PROGRAMS[program].label} does not use a CI score, so only amounts are checked.`}
            </p>
            {signedIn && choices.length > 0 && (
              <label className="inspector-copy">
                Copy from a CIVanta calculation
                <select
                  value={choices.some((c) => c.id === calculationId) ? calculationId : ""}
                  onChange={(event) => setCalculationId(event.target.value)}
                >
                  <option value="">Enter values myself</option>
                  {choices.map((choice) => (
                    <option key={choice.id} value={choice.id}>
                      {choice.plant_name}, {Number(choice.ci).toFixed(2)} g,{" "}
                      {formatDate(choice.created_at)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {calculation.isError && <Problem error={calculation.error} />}
            {calculationId !== "" && !acceptsCivantaCi && ciUnit && (
              <p className="inspector-muted">
                Only the amounts were copied. {PROGRAMS[program].label} calculates CI in its own
                way.
              </p>
            )}
            {ciUnit && (
              <div className="inspector-fields">
                <label>
                  Reported CI ({ciUnit})
                  <input
                    inputMode="decimal"
                    value={reportedCi}
                    onChange={(event) => form.set({ reportedCi: event.target.value })}
                  />
                </label>
                <label>
                  CI source
                  <select
                    value={ciSource}
                    onChange={(event) =>
                      form.set({ ciSource: event.target.value as FileInput["ciSource"] })
                    }
                  >
                    <option value="program">{model}</option>
                    {acceptsCivantaCi && <option value="civanta">CIVanta screening result</option>}
                  </select>
                </label>
              </div>
            )}
            {ciSource === "civanta" && (
              <p className="inspector-note">
                A CIVanta result is a screening estimate. Use the CI from the program&apos;s own
                method before you send the Excel file to a verifier.
              </p>
            )}
          </section>
          <details className="inspector-card inspector-amounts" open={amountsOpen}>
            <summary
              onClick={(event) => {
                event.preventDefault();
                setAmountsShown(!amountsOpen);
              }}
            >
              <span>
                <strong>{filled ? "Reported amounts" : "Add reported amounts"} (optional)</strong>
                <small>
                  {filled
                    ? `${filled} of ${rows.length} filled in`
                    : "Check then compares them with your documents"}
                </small>
              </span>
              <ChevronDown size={20} aria-hidden="true" />
            </summary>
            <table className="inspector-inputs">
              <thead>
                <tr>
                  <th scope="col">Input</th>
                  <th scope="col">Reported</th>
                  <th scope="col">Unit</th>
                </tr>
              </thead>
              <tbody>
                {checklist.map((item) => {
                  const row = rows.find((entry) => entry.key === item.key)!;
                  return (
                    <tr key={item.key}>
                      <th scope="row">
                        {item.label}
                        <small>
                          {item.evidence}
                          {item.optional && ". Only if your plant has it"}
                        </small>
                      </th>
                      <td>
                        <input
                          aria-label={`${item.label}, reported value`}
                          inputMode="decimal"
                          value={row.reported}
                          onChange={(event) => setRow(item.key, { reported: event.target.value })}
                        />
                      </td>
                      <td>
                        <select
                          aria-label={`${item.label}, unit`}
                          value={row.unit}
                          onChange={(event) => setRow(item.key, { unit: event.target.value })}
                        >
                          {unitsFor(item.kind).map((unit) => (
                            <option key={unit}>{unit}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="inspector-muted">
              Natural gas must use the same heating value (HHV or LHV) as your CI calculation.
            </p>
          </details>
        </>
      )}
    </form>
  );
}
