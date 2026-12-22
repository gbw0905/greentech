import type { Cell, Worksheet } from "exceljs";
import { checklistFor, pathwayLabel } from "./checklist.ts";
import { programOf } from "./programs.ts";
import { lcfsCiLimit, summarize, type InputCheck } from "./check.ts";
import {
  hasExamples,
  isExample,
  type FileInput,
  type InspectorDocument,
  type InspectorEvent,
  type InspectorFileDetail,
  type InspectorRecord,
} from "./contracts.ts";
import {
  explainFinding,
  formatDate,
  formatPeriod,
  statusLabel,
  statusTone,
  type Tone,
} from "./format.ts";

const EXAMPLE_NOTE = "EXAMPLE ONLY. Fictional example documents. Do not send this to a verifier.";
const DISCLAIMER =
  "Prepared with CIVanta Inspector. This is not a verification statement. An accredited verifier gives the final decision.";

const NAVY = "FF123B5A";
const INK = "FF102D40";
const MUTED = "FF5B7280";
const LINE = "FFD9E4E8";
const TONES: Record<Tone, { fill: string; text: string }> = {
  ok: { fill: "FFE1F3EA", text: "FF0B6B4A" },
  warn: { fill: "FFFDEBDC", text: "FF8A4106" },
  bad: { fill: "FFFBE3E3", text: "FF9C1F1F" },
};
const FONT = { name: "Calibri", size: 11 };
const DATE = "d mmm yyyy";
const NUMBER = "#,##0.######";
const PERCENT = "+0.0%;-0.0%;0.0%";

const safeName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[^\w.() -]+/g, "_")
    .replace(/^\.+/, "")
    .slice(-120) || "plant";

export async function sha256(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const fill = (argb: string) => ({
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb },
});

function paint(cell: Cell, tone: Tone) {
  cell.fill = fill(TONES[tone].fill);
  cell.font = { ...FONT, bold: true, color: { argb: TONES[tone].text } };
}

interface Column<T> {
  heading: string;
  width: number;
  value: (row: T) => string | number | Date | null;
  format?: string;
  /** Long text wraps, and the row grows to fit it. */
  wrap?: boolean;
  tone?: (row: T) => Tone;
}

/** Excel shows a whole number under "0.######" as "5.", so whole numbers get their own format. */
const numberFormat = (value: unknown, format?: string) =>
  format === NUMBER && Number.isInteger(value) ? "#,##0" : format;

/** Numbers sit on the right, with everything else kept a little away from them. */
const side = (format?: string) => ({
  horizontal: format === NUMBER || format === PERCENT ? ("right" as const) : ("left" as const),
  indent: 1,
});

function addTable<T>(sheet: Worksheet, top: number, columns: Column<T>[], rows: T[]) {
  columns.forEach((column, index) => {
    sheet.getColumn(index + 1).width = column.width;
    const cell = sheet.getCell(top, index + 1);
    cell.value = column.heading;
    cell.font = { ...FONT, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = fill(NAVY);
    cell.alignment = {
      vertical: "middle",
      ...side(column.format),
      wrapText: true,
    };
  });
  sheet.getRow(top).height = 26;
  rows.forEach((row, offset) => {
    const at = top + 1 + offset;
    let lines = 1;
    columns.forEach((column, index) => {
      const cell = sheet.getCell(at, index + 1);
      const value = column.value(row);
      cell.value = value;
      const format = numberFormat(value, column.format);
      if (format) cell.numFmt = format;
      cell.font = { ...FONT, bold: index === 0, color: { argb: INK } };
      cell.alignment = {
        vertical: "middle",
        ...side(column.format),
        wrapText: column.wrap === true,
      };
      cell.border = { bottom: { style: "thin", color: { argb: LINE } } };
      if (column.tone) paint(cell, column.tone(row));
      if (column.wrap && typeof value === "string")
        lines = Math.max(
          lines,
          value
            .split("\n")
            .reduce((sum, line) => sum + Math.ceil((line.length + 1) / (column.width * 1.05)), 0),
        );
    });
    // Excel allows at most 409 points.
    sheet.getRow(at).height = Math.min(409, 8 + 15 * lines);
  });
  sheet.views = [{ state: "frozen", ySplit: top, showGridLines: false }];
  if (rows.length)
    sheet.autoFilter = {
      from: { row: top, column: 1 },
      to: { row: top + rows.length, column: columns.length },
    };
  sheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: `${top}:${top}`,
  };
}

/**
 * Labels by checklist key, and document names, including those of removed documents.
 * The labels follow the file's own setup as its history is read.
 */
function namesIn(detail: InspectorFileDetail, events: InspectorEvent[]) {
  const documents = new Map<string, string>();
  for (const event of events)
    if (/^(document|examples)_added$/.test(event.action))
      for (const document of [parse(event)].flat() as InspectorDocument[])
        documents.set(document.id, document.name);
  for (const { id, name } of detail.documents) documents.set(id, name);
  return {
    documents,
    inputs: new Map(checklistFor(detail.file).map((item) => [item.key, item.label])),
  };
}

function parse(event: InspectorEvent): unknown {
  try {
    return JSON.parse(event.detail);
  } catch {
    return {};
  }
}

const plain = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 6 });

/** One history entry as a title and a sentence a verifier can read. */
function describe(event: InspectorEvent, names: ReturnType<typeof namesIn>): [string, string] {
  const detail = parse(event);
  if (event.action === "file_created" || event.action === "file_changed")
    for (const { key, label } of checklistFor(detail as FileInput)) names.inputs.set(key, label);
  const label = (key: string) => names.inputs.get(key) ?? key;
  const figure = (record: InspectorRecord) =>
    `${label(record.inputKey)}: ${plain(record.amount)} ${record.unit}, ${formatPeriod(record.periodStart, record.periodEnd)}${record.hauled ? `, ${plain(record.hauled)} hauled` : ""}`;
  const from = (record: InspectorRecord) =>
    `${figure(record)} (${names.documents.get(record.documentId) ?? "removed document"})`;
  const list = (items: unknown) => (Array.isArray(items) ? items : []);
  switch (event.action) {
    case "file_created":
    case "file_changed": {
      const input = detail as FileInput & { removed?: InspectorRecord[] };
      const reported = input.inputs
        .filter((row) => row.reported !== null)
        .map((row) => `${label(row.key)} ${plain(row.reported!)} ${row.unit}`);
      return [
        event.action === "file_created" ? "File created" : "Setup changed",
        [
          input.plantName,
          `${pathwayLabel(input.pathwayId)}, ${programOf(input.program).label}`,
          formatPeriod(input.periodStart, input.periodEnd),
          ...(input.reportedCi === null
            ? []
            : [`Reported CI ${plain(input.reportedCi)} ${programOf(input.program).ciUnit ?? ""}`]),
          ...(reported.length ? [`Reported values: ${reported.join(", ")}`] : []),
          ...(input.removed?.length
            ? [`${input.removed.length} figures removed because the inputs changed`]
            : []),
        ].join("\n"),
      ];
    }
    case "explanation_saved": {
      const { inputKey, text } = detail as { inputKey: string; text: string };
      return ["Explanation saved", `${label(inputKey)}: ${text}`];
    }
    case "document_added":
      return ["Document added", (detail as InspectorDocument).name];
    case "document_removed":
      return ["Document removed", (detail as InspectorDocument).name];
    case "examples_added":
      return ["Example files added", `${list(detail).length} fictional documents`];
    case "examples_removed":
      return ["Example files removed", `${list(detail).length} fictional documents`];
    case "documents_removed":
      return [
        "All documents removed",
        list(detail)
          .map((each) => (each as InspectorDocument).name)
          .join("\n"),
      ];
    case "ai_agreed":
      return ["AI scanning agreed to", "Documents may be sent to an outside AI service to be read"];
    case "figures_read_by_ai": {
      const lines = (records: unknown) =>
        list(records)
          .map((record) => from(record as InspectorRecord))
          .join("\n") || "No figures found";
      const again = detail as { replaced?: unknown; added?: unknown };
      return again.replaced
        ? ["Read again by AI", `Before: ${lines(again.replaced)}\nAfter: ${lines(again.added)}`]
        : ["Read by AI", lines(detail)];
    }
    case "figure_added":
      return ["Figure added by hand", from(detail as InspectorRecord)];
    case "figure_removed":
      return ["Figure removed", from(detail as InspectorRecord)];
    case "figure_confirmed": {
      const { before, after } = detail as Record<"before" | "after", InspectorRecord>;
      const changed = figure(before) !== figure(after);
      return [
        changed ? "Figure changed" : "Figure confirmed",
        changed ? `Before: ${figure(before)}\nAfter: ${from(after)}` : from(after),
      ];
    }
    case "pack_created":
      return ["Excel file created", ""];
    default:
      return [event.action, event.detail];
  }
}

/** Builds the verifier's workbook in the member's browser, so no other service sees it. */
export async function buildPack(
  detail: InspectorFileDetail,
  checks: InputCheck[],
  events: InspectorEvent[],
): Promise<{ name: string; bytes: Uint8Array }> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CIVanta Inspector";
  const { file } = detail;
  const program = programOf(file.program);
  const example = hasExamples(detail);
  const unused = checklistFor(file).filter(({ key }) => !checks.some((check) => check.key === key));
  const { open } = summarize(checks);
  const draft = open.length > 0 || !detail.documents.length;
  const names = namesIn(detail, events);
  const byKey = new Map(checks.map((check) => [check.key, check]));

  const summary = workbook.addWorksheet("Summary", { properties: { tabColor: { argb: NAVY } } });
  const inputColumns: Column<InputCheck>[] = [
    { heading: "Input", width: 25, value: (check) => check.label },
    { heading: "Unit", width: 15, value: (check) => check.unit },
    { heading: "Reported", width: 16, value: (check) => check.reported, format: NUMBER },
    {
      heading: "From evidence",
      width: 16,
      value: (check) => check.evidence && Number(check.evidence.toFixed(2)),
      format: NUMBER,
    },
    {
      heading: "Difference",
      width: 13,
      value: (check) => check.gapPct && Number((check.gapPct / 100).toFixed(3)),
      format: PERCENT,
    },
    {
      heading: "Months",
      width: 12,
      value: ({ months }) =>
        `${months.filter((month) => month.covered).length} of ${months.length}`,
    },
    { heading: "Result", width: 20, value: statusLabel, tone: statusTone },
    { heading: "Finding", width: 48, value: explainFinding, wrap: true },
    {
      heading: "Explanation from the plant",
      width: 42,
      value: (check) => check.explanation?.text ?? "",
      wrap: true,
    },
  ];
  const facts: [string, string][] = [
    ["Pathway", pathwayLabel(file.pathwayId)],
    ["Program", program.label],
    ["Reporting period", formatPeriod(file.periodStart, file.periodEnd)],
  ];
  if (file.reportedCi !== null) {
    const source = file.ciSource === "civanta" ? "CIVanta screening result" : program.model;
    facts.push([
      "Reported CI",
      `${file.reportedCi.toFixed(2)} ${program.ciUnit ?? ""} (${source})`,
    ]);
    if (file.program === "lcfs")
      facts.push(["LCFS error limit", `±${lcfsCiLimit(file.reportedCi).toFixed(2)} gCO₂e/MJ`]);
  }
  facts.push(["Documents", String(detail.documents.length)]);
  if (unused.length)
    facts.push(["Nothing recorded for", unused.map(({ label }) => label).join(", ")]);
  if (program.alsoNeeds.length) facts.push(["Not checked here", program.alsoNeeds.join("; ")]);
  facts.push(["Prepared on", formatDate(new Date().toISOString())]);
  const width = inputColumns.length;
  const banner = (row: number, text: string, size: number, height: number) => {
    summary.mergeCells(row, 1, row, width);
    const cell = summary.getCell(row, 1);
    cell.value = text;
    cell.fill = fill(NAVY);
    cell.font = { ...FONT, size, bold: size > 12, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", indent: 1 };
    summary.getRow(row).height = height;
  };
  banner(1, "CIVanta Inspector: evidence for verification", 11, 24);
  banner(2, file.plantName, 20, 38);
  summary.mergeCells(3, 1, 3, width);
  const state = summary.getCell(3, 1);
  state.value = example
    ? EXAMPLE_NOTE
    : !detail.documents.length
      ? "DRAFT. No documents yet."
      : open.length
        ? `DRAFT. ${open.length === 1 ? "1 issue is" : `${open.length} issues are`} still open.`
        : "No open issues";
  paint(state, example ? "bad" : draft ? "warn" : "ok");
  state.alignment = { vertical: "middle", indent: 1 };
  summary.getRow(3).height = 26;
  facts.forEach(([label, value], index) => {
    const row = 5 + index;
    summary.mergeCells(row, 2, row, 6);
    summary.getCell(row, 1).value = label;
    summary.getCell(row, 1).alignment = { vertical: "middle", indent: 1 };
    summary.getCell(row, 1).font = { ...FONT, color: { argb: MUTED } };
    summary.getCell(row, 2).value = value;
    summary.getCell(row, 2).alignment = { vertical: "middle", indent: 1 };
    summary.getCell(row, 2).font = { ...FONT, bold: true, color: { argb: INK } };
    summary.getRow(row).height = 19;
  });
  const top = 6 + facts.length;
  addTable(summary, top, inputColumns, checks);
  // A heading this far down would fill a small screen if it stayed in place.
  summary.views = [{ showGridLines: false }];
  const last = summary.getCell(top + checks.length + 2, 1);
  last.value = DISCLAIMER;
  last.alignment = { indent: 1 };
  last.font = { ...FONT, italic: true, color: { argb: MUTED } };

  const order = [...names.inputs.keys()];
  const numbers = new Map(detail.documents.map((document, index) => [document.id, index + 1]));
  const countedIn = (record: InspectorRecord) => byKey.get(record.inputKey)?.counted[record.id];
  addTable<InspectorRecord>(
    workbook.addWorksheet("Figures"),
    1,
    [
      { heading: "Input", width: 25, value: (record) => names.inputs.get(record.inputKey) ?? "" },
      { heading: "From", width: 14, value: (record) => new Date(record.periodStart), format: DATE },
      { heading: "To", width: 14, value: (record) => new Date(record.periodEnd), format: DATE },
      { heading: "Amount", width: 16, value: (record) => record.amount, format: NUMBER },
      { heading: "Unit", width: 15, value: (record) => record.unit },
      {
        heading: "Counted",
        width: 16,
        value: (record) => {
          const counted = countedIn(record);
          return counted === undefined ? null : Number(counted.toFixed(2));
        },
        format: NUMBER,
      },
      {
        heading: "Counted unit",
        width: 15,
        value: (record) => byKey.get(record.inputKey)?.unit ?? "",
      },
      {
        heading: "Amount hauled",
        width: 16,
        value: (record) => record.hauled ?? null,
        format: NUMBER,
      },
      {
        heading: "Status",
        width: 17,
        value: (record) => (countedIn(record) === undefined ? "Not counted" : "Counted"),
        tone: (record) => (countedIn(record) === undefined ? "warn" : "ok"),
      },
      {
        heading: "Doc no.",
        width: 11,
        value: (record) => numbers.get(record.documentId) ?? null,
      },
      {
        heading: "Document",
        width: 40,
        value: (record) => names.documents.get(record.documentId) ?? "",
        wrap: true,
      },
      { heading: "Place", width: 27, value: (record) => record.location, wrap: true },
      { heading: "Printed line", width: 46, value: (record) => record.sourceText, wrap: true },
      {
        heading: "Entered by",
        width: 15,
        value: (record) =>
          ({ ai: record.edited ? "AI, edited" : "AI", manual: "Person", example: "Example" })[
            record.origin
          ],
      },
    ],
    [...detail.records].sort(
      (a, b) =>
        order.indexOf(a.inputKey) - order.indexOf(b.inputKey) ||
        a.periodStart.localeCompare(b.periodStart),
    ),
  );

  addTable<InspectorDocument>(
    workbook.addWorksheet("Documents"),
    1,
    [
      { heading: "Doc no.", width: 11, value: (document) => numbers.get(document.id)! },
      {
        heading: "File name",
        width: 52,
        value: (document) =>
          isExample(detail, document) ? `${document.name} (fictional example)` : document.name,
        wrap: true,
      },
      {
        heading: "Figures",
        width: 12,
        value: (document) =>
          detail.records.filter((record) => record.documentId === document.id).length,
        format: NUMBER,
      },
      {
        heading: "Size (KB)",
        width: 13,
        value: (document) => Math.ceil(document.size / 1024),
        format: NUMBER,
      },
      {
        heading: "Added (UTC)",
        width: 20,
        value: (document) => new Date(document.uploadedAt),
        format: `${DATE} hh:mm`,
      },
      { heading: "SHA-256 fingerprint", width: 72, value: (document) => document.sha256 },
    ],
    detail.documents,
  );

  addTable<{ at: string; title: string; text: string }>(
    workbook.addWorksheet("Change history"),
    1,
    [
      {
        heading: "Time (UTC)",
        width: 20,
        value: (event) => new Date(event.at),
        format: `${DATE} hh:mm`,
      },
      { heading: "Change", width: 24, value: (event) => event.title },
      // Excel allows at most 32,767 characters in a cell.
      { heading: "Detail", width: 110, value: (event) => event.text.slice(0, 32_000), wrap: true },
    ],
    events.map((event) => {
      const [title, text] = describe(event, names);
      return { at: event.at, title, text };
    }),
  );

  const plant = safeName(file.plantName).replace(/[ .]+/g, "-");
  return {
    name: `${plant}-${file.periodStart}-to-${file.periodEnd}${example ? "-EXAMPLE" : draft ? "-DRAFT" : ""}.xlsx`,
    bytes: new Uint8Array(await workbook.xlsx.writeBuffer()),
  };
}
