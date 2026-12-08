/** Covers and free previews: public bucket, linked directly from the site. */
export const PUBLICATION_MEDIA_BUCKET = "publication-media";
/** Full report PDFs: private bucket, handed out through short signed links. */
export const PUBLICATION_FILES_BUCKET = "publication-files";

/** A published report as the public site shows it. */
export type Publication = {
  slug: string;
  title: string;
  kind: string;
  reportNumber: string | null;
  summary: string | null;
  publishedOn: string;
  cover: string;
  previewPdf: string;
  /** Pages in the automatic preview; null when the admin uploaded their own preview. */
  previewPages: number | null;
};

/** "The first 3 pages are available as a preview." */
export function previewLine(pages: number | null) {
  if (pages === 1) return "The first page is available as a preview.";
  if (pages) return `The first ${pages} pages are available as a preview.`;
  return "A preview of this report is available.";
}
