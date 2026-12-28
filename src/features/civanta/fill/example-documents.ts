/**
 * One fictional year of records for the pathway in the Calculator, so a member can watch AI
 * read documents before uploading their own.
 */
import { unitsFor, type ChecklistItem } from "../../inspector/checklist.ts";
import { energyPerUnit, MJ_PER_MMBTU } from "../../inspector/from-calculation.ts";
import { pathwayById } from "../../inspector/pathways.ts";
import { checklistOf } from "./values.ts";

export const EXAMPLE_YEAR = 2025;
const PLANT = ["Cedar Bend Renewables LLC", "400 Mill Road", "Fairview, IA 50000"];
/** How the months differ from the average one. */
const SEASON = [1.02, 0.93, 1.04, 0.92, 1.03, 0.99, 1.01, 1.02, 0.97, 1.03, 0.96, 1.05];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
/** The fuel in the example's year, about 1.5 billion MJ. */
const YEAR_MJ = 1.5e9;

export interface ExampleReading {
  inputKey: string;
  unit: string;
  amount: number;
  /** 1 to 12. */
  month: number;
  hauled?: number;
}

export interface ExampleDocument {
  name: string;
  issuer: string;
  address: string;
  title: string;
  meta: [string, string][];
  columns: string[];
  rows: string[][];
  total: string[];
  notes: string[];
  readings: ExampleReading[];
}

const whole = (value: number) => Math.round(value).toLocaleString("en-US");
const money = (value: number) =>
  `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
/** Twelve monthly amounts that add up to about the year's. */
const monthly = (year: number, digits = 0) =>
  SEASON.map((share) => Number(((year / 12) * share).toFixed(digits)));
const shown = (value: number, digits: number) =>
  value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Per MJ of fuel. Typical enough to look right; none of it comes from a real plant. */
function intensity(pathwayId: string) {
  const { group, technology } = pathwayById(pathwayId)!;
  const byGroup: Record<string, [gas: number, power: number]> = {
    Ethanol: [0.32, 0.0085],
    Biodiesel: [0.07, 0.0013],
    "Renewable diesel": [0.12, 0.003],
    "Sustainable aviation fuel": [0.18, 0.005],
    "Renewable gas": [0.05, 0.012],
    Hydrogen: [1.4, 0.01],
  };
  const [gas, power] = byGroup[group] ?? [0.15, 0.006];
  return { gas, power: technology === "Electrolysis" ? 0.45 : power };
}

/** The year's fuel, in the unit its checklist asks for first. */
function yearOfFuel(pathwayId: string, fuel: ChecklistItem) {
  if (fuel.kind === "gas") return 320_000;
  const perUnit = energyPerUnit(pathwayId, null);
  if (fuel.kind === "tonnes") return 82_000;
  return YEAR_MJ / (fuel.kind === "kilograms" ? 30 : (perUnit ?? 100));
}

/** How much of the feedstock one MJ of fuel takes, and how it is printed. */
function feedstockPerMj(item: ChecklistItem): [amount: number, unit: string, digits: number] {
  switch (item.kind) {
    case "corn":
      return [1 / (80.53 * 2.85), "bu", 0];
    case "wheat":
      return [1 / (80.53 * 2.75), "bu", 0];
    case "pounds":
      return [0.062, "lb", 0];
    case "volume":
      return [1.7 / 135, "gal", 0];
    case "gas":
      return [1.3 / MJ_PER_MMBTU, unitsFor("gas")[0]!, 0];
    case "gas_volume":
      return [2e-6, "MMscf", 2];
    case "hydrogen":
      return [0.012, "kg", 0];
    default:
      return [0.00011, "short ton", 0];
  }
}

export function exampleDocuments(pathwayId: string): ExampleDocument[] {
  const checklist = checklistOf(pathwayId);
  const fuel = checklist[0];
  if (!fuel) return [];
  const find = (pattern: RegExp) => checklist.find(({ key }) => pattern.test(key));
  const rate = intensity(pathwayId);
  const fuelYear = yearOfFuel(pathwayId, fuel);
  const fuelMj = fuel.kind === "gas" ? fuelYear * MJ_PER_MMBTU * 0.9 : YEAR_MJ;
  const fuelName = fuel.label.replace(/ (produced|injected)$/, "");
  const fuelUnitName = unitsFor(fuel.kind)[0]!;
  const months = MONTH_NAMES.map((name) => `${name} ${EXAMPLE_YEAR}`);
  const period = `01/01/${EXAMPLE_YEAR} to 12/31/${EXAMPLE_YEAR}`;
  const fictional = "Example document. The companies, accounts and figures are fictional.";
  const readings = (inputKey: string, unit: string, amounts: number[]) =>
    amounts.map((amount, index) => ({ inputKey, unit, amount, month: index + 1 }));

  const made = monthly(fuelYear);
  const days = months.map((_, index) => new Date(Date.UTC(EXAMPLE_YEAR, index + 1, 0)).getDate());
  const documents: ExampleDocument[] = [
    {
      name: `production-report-${EXAMPLE_YEAR}.pdf`,
      issuer: PLANT[0]!,
      address: `${PLANT[1]}, ${PLANT[2]}`,
      title: "MONTHLY PRODUCTION REPORT",
      meta: [
        ["Report no.", `CB-PR-${EXAMPLE_YEAR}`],
        ["Reporting period", period],
        ["Prepared by", "Plant operations"],
      ],
      columns: ["Month", "Days run", `${fuelName} produced (${fuelUnitName})`],
      rows: months.map((month, index) => [month, String(days[index]), whole(made[index]!)]),
      total: ["Total", String(sum(days)), whole(sum(made))],
      notes: ["Metered quantities, reconciled to tank and shipment records.", fictional],
      readings: readings(fuel.key, fuelUnitName, made),
    },
  ];

  const feedstock = checklist[1];
  if (feedstock && /^(corn|feedstock)$/.test(feedstock.key)) {
    const [perMj, unit, digits] = feedstockPerMj(feedstock);
    const received = monthly(fuelMj * perMj, digits);
    const distance = find(/^(corn|feedstock)_distance$/);
    const base = feedstock.key === "corn" ? 31 : 84;
    const miles = SEASON.map((share, index) =>
      Number((base * (2 - share) + (index % 3) * 0.6).toFixed(1)),
    );
    const name = feedstock.label.replace(/ (received|used|bought|collected|treated)$/, "");
    documents.push({
      name: `feedstock-scale-statement-${EXAMPLE_YEAR}.pdf`,
      issuer: "Tri-County Feedstock Supply",
      address: "18 Elevator Lane, Marion Junction, IA 50000",
      title: "SCALE TICKET SUMMARY",
      meta: [
        ["Statement no.", `TC-${EXAMPLE_YEAR}-0412`],
        ["Delivery period", period],
        ["Material", name],
      ],
      columns: [
        "Month",
        "Loads",
        `Net received (${unit})`,
        ...(distance ? ["Avg one-way miles"] : []),
      ],
      rows: months.map((month, index) => [
        month,
        whole(120 * SEASON[index]!),
        shown(received[index]!, digits),
        ...(distance ? [shown(miles[index]!, 1)] : []),
      ]),
      total: [
        "Total",
        whole(sum(SEASON.map((share) => 120 * share))),
        shown(sum(received), digits),
        ...(distance ? [""] : []),
      ],
      notes: [
        "Net quantities from certified scales. Miles are the average one-way haul.",
        fictional,
      ],
      readings: [
        ...readings(feedstock.key, unit, received),
        ...(distance
          ? readings(distance.key, "mi", miles).map((each, index) => ({
              ...each,
              hauled: received[index]!,
            }))
          : []),
      ],
    });
  }

  const gas = find(/^natural_gas$/);
  if (gas && !gas.optional) {
    const delivered = monthly((fuelMj * rate.gas * 1.108) / MJ_PER_MMBTU);
    const heating = SEASON.map((_, index) => 1029 + ((index * 5) % 8));
    const metered = delivered.map((value, index) => Math.round((value * 1000) / heating[index]!));
    const exact = metered.map((value, index) => Math.round((value * heating[index]!) / 1000));
    const billed = exact.map((value, index) => value * (3.05 + (index % 4) * 0.18));
    documents.push({
      name: `natural-gas-statement-${EXAMPLE_YEAR}.pdf`,
      issuer: "Northfield Gas Utility",
      address: "PO Box 2200, Northfield, IA 50000",
      title: "GAS ACCOUNT STATEMENT",
      meta: [
        ["Account", "NG-004471-02"],
        ["Meter station", "MS-118"],
        ["Statement period", period],
      ],
      columns: [
        "Service month",
        "Metered (Mcf)",
        "Heating value (Btu/cf)",
        "Delivered (MMBtu HHV)",
        "Amount",
      ],
      rows: months.map((month, index) => [
        month,
        whole(metered[index]!),
        whole(heating[index]!),
        whole(exact[index]!),
        money(billed[index]!),
      ]),
      total: ["Total", whole(sum(metered)), "", whole(sum(exact)), money(sum(billed))],
      notes: ["MMBtu = Mcf x heating value / 1,000. Heating values are gross (HHV).", fictional],
      readings: readings(gas.key, "MMBtu (HHV)", exact),
    });
  }

  const power = find(/^electricity$/);
  if (power) {
    // Meters read in steps of their multiplier.
    const used = monthly(fuelMj * rate.power).map((value) => Math.round(value / 800) * 800);
    const onPeak = used.map((value) => Math.round((value * 0.42) / 800) * 800);
    const billed = used.map((value, index) => value * (0.071 + (index % 3) * 0.002));
    documents.push({
      name: `electricity-statement-${EXAMPLE_YEAR}.pdf`,
      issuer: "Valley Electric Cooperative",
      address: "88 Substation Road, Fairview, IA 50000",
      title: "ELECTRIC ACCOUNT STATEMENT",
      meta: [
        ["Account", "VE-7731-02"],
        ["Rate schedule", "LP-4 Large Power"],
        ["Statement period", period],
      ],
      columns: ["Service month", "On-peak (kWh)", "Off-peak (kWh)", "Total (kWh)", "Amount"],
      rows: months.map((month, index) => [
        month,
        whole(onPeak[index]!),
        whole(used[index]! - onPeak[index]!),
        whole(used[index]!),
        money(billed[index]!),
      ]),
      total: [
        "Total",
        whole(sum(onPeak)),
        whole(sum(used) - sum(onPeak)),
        whole(sum(used)),
        money(sum(billed)),
      ],
      notes: ["Meter E-2201, multiplier 800. All reads are actual.", fictional],
      readings: readings(power.key, "kWh", used),
    });
  }
  return documents;
}

/** The standard PDF fonts hold Western characters only. */
const printable = (text: string) =>
  text
    .replace(/₂/g, "2")
    .replace(/³/g, "3")
    .replace(/[^\x20-\x7e]/g, "");

/** The documents as black and white PDF files, like the ones a plant is sent. */
export async function exampleFiles(pathwayId: string): Promise<File[]> {
  const { PDFDocument, StandardFonts, grayscale } = await import("pdf-lib");
  return Promise.all(
    exampleDocuments(pathwayId).map(async (document) => {
      const pdf = await PDFDocument.create();
      pdf.setTitle(printable(document.title));
      const page = pdf.addPage([612, 792]);
      const [font, bold] = await Promise.all([
        pdf.embedFont(StandardFonts.Helvetica),
        pdf.embedFont(StandardFonts.HelveticaBold),
      ]);
      const ink = grayscale(0.08);
      const soft = grayscale(0.4);
      const write = (
        value: string,
        x: number,
        y: number,
        { size = 9, strong = false, color = ink, right = false } = {},
      ) => {
        const face = strong ? bold : font;
        const text = printable(value);
        const left = right ? x - face.widthOfTextAtSize(text, size) : x;
        page.drawText(text, { x: left, y, size, font: face, color });
      };
      const rule = (y: number, thickness = 0.6) =>
        page.drawLine({ start: { x: 44, y }, end: { x: 568, y }, thickness, color: ink });

      write(document.issuer, 44, 738, { size: 17, strong: true });
      write(document.address, 44, 723, { color: soft });
      write(document.title, 568, 738, { size: 11, strong: true, right: true });
      write("Page 1 of 1", 568, 723, { color: soft, right: true });
      rule(710, 1.6);

      write("BILL TO", 44, 690, { size: 7.5, strong: true, color: soft });
      PLANT.forEach((line, index) => write(line, 44, 677 - index * 12, { strong: index === 0 }));
      document.meta.forEach(([label, value], index) => {
        write(label, 330, 690 - index * 14, { color: soft });
        write(value, 568, 690 - index * 14, { strong: true, right: true });
      });

      // The first column starts at the left; every number column ends at its right edge.
      const first = 110;
      const width = (524 - first) / (document.columns.length - 1);
      const x = (column: number) => (column === 0 ? 50 : 44 + first + column * width - 6);
      const line = (cells: string[], y: number, options: { strong?: boolean; size?: number }) =>
        cells.forEach((cell, column) =>
          write(cell, x(column), y, { ...options, right: column > 0 }),
        );
      let y = 612;
      page.drawRectangle({ x: 44, y: y - 7, width: 524, height: 22, color: grayscale(0.9) });
      line(document.columns, y, { strong: true, size: 7.5 });
      rule(y - 7, 1);
      y -= 24;
      for (const row of document.rows) {
        line(row, y, {});
        page.drawLine({
          start: { x: 44, y: y - 6 },
          end: { x: 568, y: y - 6 },
          thickness: 0.3,
          color: grayscale(0.7),
        });
        y -= 19;
      }
      line(document.total, y - 2, { strong: true });
      rule(y - 10, 1);

      document.notes.forEach((note, index) =>
        write(note, 44, y - 34 - index * 13, { size: 8, color: soft }),
      );
      write("Authorised signature", 440, 92, { size: 8, color: soft });
      page.drawLine({ start: { x: 440, y: 104 }, end: { x: 568, y: 104 }, thickness: 0.6 });
      rule(62);
      write(`${document.issuer}  |  billing@example.com  |  1-800-555-0100`, 44, 48, {
        size: 7.5,
        color: soft,
      });
      const bytes = await pdf.save();
      return new File([bytes as BlobPart], document.name, { type: "application/pdf" });
    }),
  );
}
