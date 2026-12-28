import type { Cell, Workbook, Worksheet } from "exceljs";
import { checklistFor, pathwayLabel } from "./checklist.ts";
import { energyPerUnit, fuelUnit } from "./from-calculation.ts";
import { factorsFor, type FactorRow, type PackReference } from "./pack-factors.ts";
import { pathwayById, type Pathway } from "./pathways.ts";
import { programOf } from "./programs.ts";
import { lcfsCiLimit, summarize, type InputCheck } from "./check.ts";
import {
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

const DISCLAIMER =
  "Prepared with CIVanta Inspector. This is not a verification statement. An accredited verifier gives the final decision.";

/* The colours and type of the CIVanta calculator's Excel report. */
const NAVY = "FF0E2A43";
const GREEN = "FF126F56";
const DEEP_GREEN = "FF064D42";
const INK = "FF15354B";
const MUTED = "FF5E7581";
const LINE = "FFDCE6ED";
const WHITE = "FFFFFFFF";
const WASH = "FFF2F7FA";
const MINT = "FFF2F8F6";
const PALE = "FFE8F5EF";
const MIST = "FFEDF4F8";
const TONES: Record<Tone, { fill: string; text: string }> = {
  ok: { fill: "FFE1F3EA", text: "FF0B6B4A" },
  warn: { fill: "FFFDEBDC", text: "FF8A4106" },
  bad: { fill: "FFFBE3E3", text: "FF9C1F1F" },
};
const FONT = { name: "Arial", size: 10.5 };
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

/** One full-width line of the heading block or a section title. */
function band(
  sheet: Worksheet,
  row: number,
  span: number,
  value: string | null,
  look: { size: number; bold?: boolean; color: string; fill: string; height: number },
) {
  sheet.mergeCells(row, 1, row, span);
  const cell = sheet.getCell(row, 1);
  cell.value = value;
  cell.fill = fill(look.fill);
  cell.font = { ...FONT, size: look.size, bold: look.bold ?? false, color: { argb: look.color } };
  cell.alignment = { vertical: "middle", wrapText: true };
  sheet.getRow(row).height = look.height;
  return cell;
}

const section = (sheet: Worksheet, row: number, span: number, title: string) =>
  band(sheet, row, span, title, {
    size: 11.5,
    bold: true,
    color: DEEP_GREEN,
    fill: PALE,
    height: 25,
  });

interface Heading {
  plant: string;
  pathway: string;
  exported: string;
  logo: number | undefined;
}

/** A new sheet under the same heading block as the calculator's report: rows 1 to 7. */
function addSheet(
  workbook: Workbook,
  name: string,
  title: string,
  widths: number[],
  heading: Heading,
) {
  const sheet = workbook.addWorksheet(name, {
    properties: { tabColor: { argb: name === "Summary" ? NAVY : GREEN } },
    views: [{ state: "frozen", ySplit: 9, showGridLines: false }],
  });
  widths.forEach((width, index) => void (sheet.getColumn(index + 1).width = width));
  const span = Math.min(6, widths.length);
  const white = { fill: WHITE };
  band(sheet, 1, span, null, { ...white, size: 11, color: NAVY, height: 76 });
  band(sheet, 2, span, heading.plant, {
    ...white,
    size: 16,
    bold: true,
    color: NAVY,
    height: 26,
  });
  band(sheet, 3, span, `${name} / ${heading.pathway}`, {
    ...white,
    size: 12.5,
    bold: true,
    color: DEEP_GREEN,
    height: 27,
  });
  band(sheet, 4, span, `Exported ${heading.exported} · globalbioenergywatch.org`, {
    ...white,
    size: 10,
    color: MUTED,
    height: 21,
  }).border = { bottom: { style: "medium", color: { argb: GREEN } } };
  band(sheet, 5, span, title, { size: 10.5, color: DEEP_GREEN, fill: MINT, height: 34 });
  const small = { size: 9.5, color: MUTED, fill: MIST };
  band(sheet, 6, span, "CIVanta Inspector · Evidence for verification", { ...small, height: 24 });
  band(
    sheet,
    7,
    span,
    `© ${new Date().getFullYear()} Global Bioenergy Watch · Confidential when containing private data · See Copyright & Data Protection`,
    { ...small, height: 34 },
  );
  if (heading.logo !== undefined)
    sheet.addImage(heading.logo, { tl: { col: 0.05, row: 0.02 }, ext: { width: 96, height: 96 } });
  sheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.4, right: 0.4, top: 0.55, bottom: 0.65, header: 0.25, footer: 0.3 },
  };
  sheet.headerFooter = {
    oddFooter: `&L© ${new Date().getFullYear()} Global Bioenergy Watch. All rights reserved.&RPage &P / &N`,
  };
  return sheet;
}

/** The closing line under each sheet's last row. */
function footer(sheet: Worksheet) {
  band(
    sheet,
    sheet.rowCount + 2,
    sheet.columnCount,
    `© ${new Date().getFullYear()} Global Bioenergy Watch · CIVanta Inspector Excel report`,
    { size: 9, color: MUTED, fill: MINT, height: 24 },
  );
}

/** A header row and its rows, starting at `top`. Column widths are set by the sheet. */
function addTable<T>(sheet: Worksheet, top: number, columns: Column<T>[], rows: T[]) {
  const edge = { style: "thin" as const, color: { argb: WHITE } };
  columns.forEach((column, index) => {
    const cell = sheet.getCell(top, index + 1);
    cell.value = column.heading;
    cell.font = { ...FONT, bold: true, color: { argb: WHITE } };
    cell.fill = fill(NAVY);
    cell.border = { right: edge };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  sheet.getRow(top).height = 26;
  addRows(sheet, top + 1, columns, rows);
}

function addRows<T>(sheet: Worksheet, first: number, columns: Column<T>[], rows: T[]) {
  rows.forEach((row, offset) => {
    const at = first + offset;
    let lines = 1;
    columns.forEach((column, index) => {
      const cell = sheet.getCell(at, index + 1);
      const value = column.value(row);
      cell.value = value;
      const format = numberFormat(value, column.format);
      if (format) cell.numFmt = format;
      cell.font = { ...FONT, color: { argb: INK } };
      cell.fill = fill(at % 2 ? WASH : WHITE);
      cell.alignment = { vertical: "middle", ...side(column.format), wrapText: true };
      cell.border = { bottom: { style: "hair", color: { argb: LINE } } };
      if (column.tone) paint(cell, column.tone(row));
      if (typeof value === "string")
        lines = Math.max(
          lines,
          value
            .split("\n")
            .reduce((sum, line) => sum + Math.ceil((line.length + 1) / (column.width * 0.95)), 0),
        );
    });
    // Excel allows at most 409 points.
    sheet.getRow(at).height = Math.min(409, Math.max(21, 6 + 14 * lines));
  });
}

/** A sheet that is one titled table. */
function tableSheet<T>(
  workbook: Workbook,
  heading: Heading,
  name: string,
  title: string,
  part: string,
  columns: Column<T>[],
  rows: T[],
) {
  const sheet = addSheet(
    workbook,
    name,
    title,
    columns.map((column) => column.width),
    heading,
  );
  section(sheet, 8, columns.length, `01   ${part}`);
  addTable(sheet, 9, columns, rows);
  if (rows.length)
    sheet.autoFilter = {
      from: { row: 9, column: 1 },
      to: { row: 9 + rows.length, column: columns.length },
    };
  footer(sheet);
}

interface Text {
  heading: string;
  width: number;
}
/** Plain text rows under their headings. */
const textColumns = (columns: Text[]): Column<string[]>[] =>
  columns.map((column, index) => ({ ...column, value: (row) => row[index] ?? "" }));

const KEYS = [
  ["Matches", "The evidence supports the reported value for the whole period."],
  ["Complete", "Every month has evidence, but no reported value was entered to compare."],
  ["Explained", "The plant explained the difference. See the explanation beside it."],
  ["Mismatch", "The evidence differs from the reported value by more than the allowed gap."],
  ["No evidence", "No document supports this input yet."],
  ["Month missing", "Part of the reporting period has no evidence."],
  ["Unusual month", "One month is far from the others, so a digit or unit may be wrong."],
  ["Duplicate", "Two figures have the same dates and amount."],
  ["Counted twice", "A longer record covers dates that shorter ones already cover."],
  ["Outside period", "A figure's dates fall outside the reporting period."],
  ["Check unit", "A figure's unit cannot be converted."],
  ["Needs quantities", "Distances differ, but the amount hauled is missing."],
  ["+1, +2 after a result", "How many other issues the same input has. See Finding."],
  ["AI / AI, edited / Person", "Who entered the figure: AI, AI and then a person, or a person."],
  ["DRAFT", "An issue is still open and unexplained, or there are no documents yet."],
  ["SHA-256 fingerprint", "Changes if the document is altered after it was added."],
  ["Reference factor", "A published value shown for context. Inspector does not apply it."],
];

const NOTICES = [
  ["Copyright", "Global Bioenergy Watch. All rights reserved in original GBW content."],
  [
    "Permitted use",
    "This workbook is made to be given to your verifier, with the original documents.",
  ],
  [
    "Intellectual property",
    "CIvanta’s original software, workbook design, proprietary calculation logic, models and analytical methods remain the intellectual property of GBW. Third-party data, factors and methodologies remain subject to their respective ownership and terms.",
  ],
  [
    "Redistribution and reuse",
    "Do not distribute, publish, resell, sublicense or incorporate GBW’s proprietary workbook materials into another product without prior written permission, except as permitted by applicable law or written agreement.",
  ],
  [
    "Confidentiality",
    "Treat non-public facility data, commercial information, model details and identifiable results as confidential.",
  ],
  [
    "Participant data ownership",
    "Participants retain their rights in data and materials they supply. This notice does not transfer ownership of participant data to GBW.",
  ],
  [
    "Secure storage and sharing",
    "Store downloaded files in an approved, access-controlled location. Share only with authorized colleagues who need the information.",
  ],
  [
    "Workbook security",
    "This workbook is editable and is not password-protected. These notices do not technically restrict copying, editing or redistribution.",
  ],
  [
    "Results and limitations",
    "This is not a verification statement. An accredited verifier gives the final decision.",
  ],
  ["Questions and permissions", "info@globalbioenergywatch.org"],
  ["Website", "https://www.globalbioenergywatch.org/civanta"],
];

const PROGRAM_LINKS: Record<string, string> = {
  lcfs: "https://ww2.arb.ca.gov/our-work/programs/low-carbon-fuel-standard",
  rfs: "https://www.epa.gov/renewable-fuel-standard-program",
  "45z": "https://www.irs.gov/pub/irs-drop/n-26-53.pdf",
};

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
      return ["Documents added", `${list(detail).length} documents`];
    case "examples_removed":
      return ["Documents removed", `${list(detail).length} documents`];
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

type FileSetup = InspectorFileDetail["file"];

/** Fuel energy per unit: the one conversion CIVanta fixes for this pathway, when it does. */
function energyBasis(pathway: Pathway, file: FileSetup) {
  const energy = energyPerUnit(pathway.id, null);
  const fuel = checklistFor(file)[0];
  if (energy === null || !fuel) return null;
  return { energy, unit: `MJ/${fuelUnit(fuel.kind)}`, label: fuel.label };
}

/** The factors that belong to this file, then CIVanta's whole library, each with its source. */
function addFactorSheets(
  workbook: Workbook,
  heading: Heading,
  pathway: Pathway,
  file: FileSetup,
  reference: PackReference,
) {
  type Applied = { input: string; factor: FactorRow };
  const basis = energyBasis(pathway, file);
  const applied: Applied[] = [
    ...(basis
      ? [
          {
            input: basis.label,
            factor: {
              group: "Energy basis",
              item: "Fuel energy per unit (LHV)",
              value: basis.energy,
              unit: basis.unit,
              source: "CIVanta calculator energy basis",
              detail: "Used to state an input per MJ of fuel",
            },
          },
        ]
      : []),
    ...factorsFor(pathway, checklistFor(file), reference.factors),
  ];
  tableSheet<Applied>(
    workbook,
    heading,
    "Emission factors",
    "Reference values for this file's inputs. Inspector checks amounts and does not apply them.",
    "Factors by input",
    [
      { heading: "Input in this file", width: 30, value: (row) => row.input },
      { heading: "Factor", width: 46, value: (row) => row.factor.item },
      { heading: "Value", width: 14, value: (row) => row.factor.value, format: NUMBER },
      { heading: "Unit", width: 24, value: (row) => row.factor.unit },
      { heading: "Source", width: 60, value: (row) => row.factor.source },
      { heading: "Basis / detail", width: 52, value: (row) => row.factor.detail ?? "" },
    ],
    applied,
  );

  const grids: FactorRow[] = Object.entries(reference.grids).map(([region, value]) => ({
    group: "Dairy model grid references",
    item: region,
    value,
    unit: "gCO2e/kWh",
    source: "GBW dairy model reference",
  }));
  const groups = new Map<string, FactorRow[]>();
  for (const row of [...reference.factors, ...grids])
    groups.set(row.group, [...(groups.get(row.group) ?? []), row]);
  const library: Column<FactorRow>[] = [
    { heading: "Item", width: 53, value: (row) => row.item },
    { heading: "Value", width: 14, value: (row) => row.value, format: NUMBER },
    { heading: "Unit", width: 25, value: (row) => row.unit },
    { heading: "Source", width: 70, value: (row) => row.source },
    { heading: "Basis / detail", width: 68, value: (row) => row.detail ?? "" },
  ];
  const sheet = addSheet(
    workbook,
    "Global factor library",
    "Reference catalog · separate from facility factors",
    library.map((column) => column.width),
    heading,
  );
  // One header for every group, since it stays in view while the groups scroll.
  section(sheet, 8, library.length, "01   Reference factors by group");
  addTable(sheet, 9, library, []);
  let at = 10;
  for (const [group, rows] of groups) {
    section(sheet, at, library.length, group);
    addRows(sheet, at + 1, library, rows);
    at += rows.length + 1;
  }
  footer(sheet);
}

/** Where each factor comes from, and how Inspector compares the evidence. */
function addSourcesSheet(
  workbook: Workbook,
  heading: Heading,
  pathway: Pathway,
  file: FileSetup,
  reference: PackReference,
) {
  const sources = new Map<string, Set<string>>();
  for (const { source, group } of reference.factors)
    sources.set(source, (sources.get(source) ?? new Set()).add(group));
  const program = programOf(file.program);
  const link = PROGRAM_LINKS[file.program];
  const basis = energyBasis(pathway, file);
  tableSheet(
    workbook,
    heading,
    "Sources & methods",
    "Factor sources, calculation methods and reference links",
    "Methods and sources",
    textColumns([
      { heading: "Topic", width: 40 },
      { heading: "Method or source", width: 76 },
      { heading: "Application", width: 70 },
    ]),
    [
      ...[...sources].map(([source, groups]) => ["Factor source", source, [...groups].join(", ")]),
      [
        "Evidence totals",
        "Bills and records inside the reporting period, converted to one unit",
        "A bill that crosses the edge of the period is split by days",
      ],
      [
        "Comparison",
        "Total from evidence against the reported value",
        "Each input has its own tolerance",
      ],
      ...(basis
        ? [
            [
              "Fuel energy basis",
              "CIVanta calculator energy basis (LHV)",
              `${basis.energy} ${basis.unit}`,
            ],
          ]
        : []),
      ...(link ? [[program.label, link, "Program rules"]] : []),
      ["CIVanta workflow", "https://www.globalbioenergywatch.org/civanta", "CIVanta Inspector"],
    ],
  );
}

/** Builds the verifier's workbook in the member's browser, so no other service sees it. */
export async function buildPack(
  detail: InspectorFileDetail,
  checks: InputCheck[],
  events: InspectorEvent[],
  reference: PackReference,
): Promise<{ name: string; bytes: Uint8Array }> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CIVanta Inspector";
  const { file } = detail;
  const program = programOf(file.program);
  const unused = checklistFor(file).filter(({ key }) => !checks.some((check) => check.key === key));
  const { open } = summarize(checks);
  const draft = open.length > 0 || !detail.documents.length;
  const names = namesIn(detail, events);
  const byKey = new Map(checks.map((check) => [check.key, check]));

  const pathway = pathwayById(file.pathwayId)!;
  const heading: Heading = {
    plant: file.plantName,
    pathway: pathwayLabel(file.pathwayId),
    exported: new Date().toISOString().slice(0, 10),
    logo:
      reference.logo &&
      workbook.addImage({ buffer: reference.logo as unknown as ArrayBuffer, extension: "png" }),
  };
  const inputColumns: Column<InputCheck>[] = [
    { heading: "Input", width: 28, value: (check) => check.label },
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
    { heading: "Finding", width: 48, value: explainFinding },
    {
      heading: "Explanation from the plant",
      width: 42,
      value: (check) => check.explanation?.text ?? "",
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

  const issues = open.length
    ? `${open.length === 1 ? "1 issue is" : `${open.length} issues are`} still open: ${
        open.length === 1
          ? `${open[0]!.label}. ${explainFinding(open[0]!)}`
          : `${open.map(({ label }) => label).join(", ")}.`
      }`
    : "";
  const width = inputColumns.length;
  const summary = addSheet(
    workbook,
    "Summary",
    "What the evidence supports, input by input",
    inputColumns.map((column) => column.width),
    heading,
  );
  paint(
    band(
      summary,
      8,
      width,
      !detail.documents.length
        ? "DRAFT. No documents yet."
        : issues
          ? `DRAFT. ${issues}`
          : "No open issues",
      { size: 11, color: INK, fill: WHITE, height: 26 },
    ),
    draft ? "warn" : "ok",
  );
  section(summary, 9, width, "01   What this file covers");
  facts.forEach(([label, value], index) => {
    const row = 10 + index;
    summary.mergeCells(row, 2, row, 6);
    [label, value].forEach((text, column) => {
      const cell = summary.getCell(row, column + 1);
      cell.value = text;
      cell.fill = fill(row % 2 ? WASH : WHITE);
      cell.font = { ...FONT, bold: column === 1, color: { argb: column ? INK : MUTED } };
      cell.alignment = { vertical: "middle", indent: 1, wrapText: true };
      cell.border = { bottom: { style: "hair", color: { argb: LINE } } };
    });
    summary.getRow(row).height = Math.max(21, 6 + 14 * Math.ceil(value.length / 85));
  });
  const results = 11 + facts.length;
  section(summary, results, width, "02   Results by input");
  addTable(summary, results + 1, inputColumns, checks);
  const last = summary.getCell(results + checks.length + 3, 1);
  last.value = DISCLAIMER;
  last.font = { ...FONT, italic: true, color: { argb: MUTED } };
  // A frozen heading would fill a small screen, and the results have their own header further down.
  summary.views = [{ showGridLines: false }];
  footer(summary);

  const order = [...names.inputs.keys()];
  const numbers = new Map(detail.documents.map((document, index) => [document.id, index + 1]));
  const countedIn = (record: InspectorRecord) => byKey.get(record.inputKey)?.counted[record.id];
  tableSheet<InspectorRecord>(
    workbook,
    heading,
    "Figures",
    "Every figure with its dates, document, page and printed line",
    "Evidence figures",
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
      },
      { heading: "Place", width: 27, value: (record) => record.location },
      { heading: "Printed line", width: 46, value: (record) => record.sourceText },
      {
        heading: "Entered by",
        width: 15,
        value: (record) =>
          ({ ai: record.edited ? "AI, edited" : "AI", manual: "Person", example: "Pre-filled" })[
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

  tableSheet<InspectorDocument>(
    workbook,
    heading,
    "Documents",
    "Every file used, with a fingerprint that shows if it was changed later",
    "Files used",
    [
      { heading: "Doc no.", width: 11, value: (document) => numbers.get(document.id)! },
      {
        heading: "File name",
        width: 52,
        value: (document) => document.name,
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

  tableSheet<{ at: string; title: string; text: string }>(
    workbook,
    heading,
    "Change history",
    "What was added, changed or removed, and when",
    "Changes",
    [
      {
        heading: "Time (UTC)",
        width: 20,
        value: (event) => new Date(event.at),
        format: `${DATE} hh:mm`,
      },
      { heading: "Change", width: 24, value: (event) => event.title },
      // Excel allows at most 32,767 characters in a cell.
      { heading: "Detail", width: 110, value: (event) => event.text.slice(0, 32_000) },
    ],
    events.map((event) => {
      const [title, text] = describe(event, names);
      return { at: event.at, title, text };
    }),
  );

  addFactorSheets(workbook, heading, pathway, file, reference);
  tableSheet(
    workbook,
    heading,
    "Keys",
    "How to read this workbook",
    "Terms",
    textColumns([
      { heading: "Key", width: 38 },
      { heading: "Meaning", width: 95 },
    ]),
    KEYS,
  );
  addSourcesSheet(workbook, heading, pathway, file, reference);
  tableSheet(
    workbook,
    heading,
    "Copyright & Data Protection",
    "Copyright, permitted use and data protection",
    "Guidelines",
    textColumns([
      { heading: "Topic", width: 35 },
      { heading: "Guidelines", width: 105 },
    ]),
    NOTICES,
  );

  const plant = safeName(file.plantName).replace(/[ .]+/g, "-");
  return {
    name: `${plant}-${file.periodStart}-to-${file.periodEnd}${draft ? "-DRAFT" : ""}.xlsx`,
    bytes: new Uint8Array(await workbook.xlsx.writeBuffer()),
  };
}
