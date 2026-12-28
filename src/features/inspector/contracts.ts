import { z } from "zod";
import { pathwayById } from "./pathways.ts";
import { PROGRAM_IDS, type ProgramId } from "./programs.ts";

/** Vercel refuses larger request bodies, so AI could not read a larger file. */
export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
export const DOCUMENT_TYPES = ["pdf", "png", "jpg", "heic", "xlsx", "xls", "csv"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** The stored type for a file name, or null when Inspector cannot read it. */
export function documentType(fileName: string): DocumentType | null {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (ext === "jpeg") return "jpg";
  if (ext === "heif") return "heic";
  return DOCUMENT_TYPES.find((type) => type === ext) ?? null;
}

export const isoDate = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(value);
}, "Enter a valid date.");

const amount = z.number().finite().min(0).max(1e15);

export const reportedInputSchema = z.object({
  key: z.string().min(1).max(60),
  reported: amount.nullable(),
  unit: z.string().min(1).max(40),
  /** This input's part of the reported CI in gCO2e/MJ, when known. */
  ciShare: z.number().finite().min(-1e4).max(1e4).nullable(),
});
export type ReportedInput = z.infer<typeof reportedInputSchema>;

export const fileInputSchema = z
  .object({
    plantName: z.string().trim().min(1, "Enter a plant name.").max(120),
    program: z.enum(PROGRAM_IDS),
    pathwayId: z.string().refine((id) => pathwayById(id) !== undefined, "Choose a pathway."),
    periodStart: isoDate,
    periodEnd: isoDate,
    /** Optional: evidence can be collected before a CI has been reported. */
    reportedCi: z.number().finite().min(-1000).max(1000).nullable(),
    ciSource: z.enum(["program", "civanta"]),
    inputs: z.array(reportedInputSchema).max(40),
  })
  .refine((file) => file.periodEnd > file.periodStart, "The period must end after it starts.")
  .refine(
    (file) => Date.parse(file.periodEnd) - Date.parse(file.periodStart) <= 731 * 86_400_000,
    "A verification file can cover up to 24 months.",
  );
export type FileInput = z.infer<typeof fileInputSchema>;

export const recordInputSchema = z
  .object({
    inputKey: z.string().min(1).max(60),
    /** Negative for a credit or correction. */
    amount: z.number().finite().min(-1e15).max(1e15),
    unit: z.string().min(1).max(40),
    periodStart: isoDate,
    periodEnd: isoDate,
    location: z.string().trim().max(120),
    /** For a distance: how much was hauled that far, in the checklist's weight unit. */
    hauled: z.number().finite().positive().max(1e15).nullable().optional(),
  })
  .refine((record) => record.periodEnd >= record.periodStart, "The end date is before the start.");
export type RecordInput = z.infer<typeof recordInputSchema>;

export interface Explanation {
  text: string;
  at: string;
  fingerprint: string;
}

export interface InspectorFile {
  id: string;
  plantName: string;
  program: ProgramId;
  pathwayId: string;
  periodStart: string;
  periodEnd: string;
  reportedCi: number | null;
  ciSource: FileInput["ciSource"];
  inputs: ReportedInput[];
  explanations: Record<string, Explanation>;
  createdAt: string;
  /** When the member agreed to send this file's documents to AI. */
  aiConsentAt?: string;
  /** The dates to restore when the example files are removed. */
  periodBeforeExamples?: { start: string; end: string } | undefined;
  /** The setup to restore when example files had to change the pathway. */
  setupBeforeExamples?:
    | Pick<InspectorFile, "pathwayId" | "inputs" | "reportedCi" | "ciSource" | "explanations">
    | undefined;
}

export interface InspectorDocument {
  id: string;
  name: string;
  type: DocumentType;
  size: number;
  sha256: string;
  uploadedAt: string;
  /** One of the fictional example documents. */
  example?: boolean;
  /** AI read it and found no figure for this checklist. */
  nothingFound?: boolean;
}

export interface InspectorRecord {
  id: string;
  documentId: string;
  inputKey: string;
  amount: number;
  unit: string;
  periodStart: string;
  periodEnd: string;
  location: string;
  sourceText: string;
  /** "example" figures came with the example files saved before AI read those too. */
  origin: "ai" | "manual" | "example";
  /** A person changed what AI read. */
  edited?: boolean;
  hauled?: number | null | undefined;
}

export interface InspectorEvent {
  id: number;
  action: string;
  detail: string;
  at: string;
}

export interface InspectorFileDetail {
  file: InspectorFile;
  documents: InspectorDocument[];
  records: InspectorRecord[];
}

export const isExample = (detail: InspectorFileDetail, document: InspectorDocument) =>
  document.example === true ||
  detail.records.some((record) => record.documentId === document.id && record.origin === "example");

export const hasExamples = (detail: InspectorFileDetail) =>
  detail.documents.some((document) => isExample(detail, document));
