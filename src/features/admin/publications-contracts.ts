import { z } from "zod";

/** One report in the admin Publications list (drafts included). */
export type AdminPublication = {
  id: string;
  slug: string;
  title: string;
  kind: string;
  reportNumber: string | null;
  summary: string | null;
  publishedOn: string;
  isPublished: boolean;
  sortOrder: number;
  coverUrl: string;
  previewUrl: string;
  previewPages: number | null;
  fileName: string;
  updatedBy: string;
  updatedAt: string;
};

export const PUBLICATION_KINDS = ["Report", "Policy brief", "Working paper", "Analysis"] as const;

export const UPLOAD_ROLES = ["cover", "preview", "file"] as const;
export type UploadRole = (typeof UPLOAD_ROLES)[number];

/** Covers may be images; previews and full reports are PDFs. */
export const UPLOAD_TYPES: Record<UploadRole, readonly string[]> = {
  cover: ["image/jpeg", "image/png", "image/webp"],
  preview: ["application/pdf"],
  file: ["application/pdf"],
};

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export function extensionFor(contentType: string) {
  return EXTENSIONS[contentType] ?? "bin";
}

/** Storage paths are always "<slug>/<uuid>.<ext>", made by the server. */
export const STORAGE_PATH = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[0-9a-f-]{36}\.(?:jpg|png|webp|pdf)$/;

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "Biofuel for Climate Mitigation" -> "biofuel-for-climate-mitigation". */
export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}

const slugInput = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, { error: "Enter a link name." })
  .max(80)
  .regex(SLUG, { error: "Use lowercase letters, numbers and single dashes only." });

export const uploadRequestInput = z.object({
  slug: slugInput,
  files: z
    .array(
      z.object({
        role: z.enum(UPLOAD_ROLES),
        contentType: z.string(),
      }),
    )
    .min(1)
    .max(3)
    .refine((files) => files.every((f) => UPLOAD_TYPES[f.role].includes(f.contentType)), {
      error: "Covers must be JPG, PNG or WebP; reports and previews must be PDF.",
    }),
});

export type UploadRequestInput = z.input<typeof uploadRequestInput>;

export type SignedUpload = { role: UploadRole; bucket: string; path: string; token: string };

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);

const storagePath = z.string().regex(STORAGE_PATH, { error: "Invalid file path." });

/** Create or edit a report. Paths are set only when that file was uploaded again. */
export const savePublicationInput = z.object({
  id: z.uuid().nullable().default(null),
  slug: slugInput,
  title: z.string().trim().min(1, { error: "Enter a title." }).max(300),
  kind: z.string().trim().min(1).max(60).default("Report"),
  reportNumber: optionalText(60).default(""),
  summary: optionalText(2000).default(""),
  publishedOn: z.iso.date({ error: "Pick a publication date." }),
  isPublished: z.boolean().default(false),
  coverPath: storagePath.nullable().default(null),
  previewPath: storagePath.nullable().default(null),
  /** Pages in the automatic preview, or null for an uploaded preview. Only read with previewPath. */
  previewPages: z.int().min(1).max(100).nullable().default(null),
  filePath: storagePath.nullable().default(null),
  fileName: z.string().trim().max(200).nullable().default(null),
});

export type SavePublicationInput = z.input<typeof savePublicationInput>;
export type SavePublicationData = z.output<typeof savePublicationInput>;

export const publicationIdInput = z.object({ id: z.uuid() });

export const setPublishedInput = z.object({ id: z.uuid(), isPublished: z.boolean() });

export const moveInput = z.object({ id: z.uuid(), direction: z.enum(["up", "down"]) });

/** File name readers get when downloading, e.g. "Report_GBW_08001.pdf". */
export function downloadName(name: string) {
  const base = name
    .replace(/\.pdf$/i, "")
    .replace(/[^\w.-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `${base || "report"}.pdf`;
}

/** Moves one item up or down a list; the list is returned unchanged at either end. */
export function moveItem<T>(items: T[], index: number, direction: "up" | "down") {
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
