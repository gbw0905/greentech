import { supabase } from "@/integrations/supabase/client";
import type { SignedUpload } from "./publications-contracts";

/** Matches the bucket limits in migration 20261208120000_publications. */
export const MAX_REPORT_BYTES = 100 * 1024 * 1024;
export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;

/** A PDF of the first `pages` pages of the report, for visitors who aren't signed in. */
export async function makePreviewPdf(report: File, pages: number) {
  const { PDFDocument } = await import("pdf-lib");
  let source;
  try {
    source = await PDFDocument.load(await report.arrayBuffer());
  } catch {
    throw new Error(
      "Couldn't read this PDF to make the preview (it may be password protected). Upload a preview PDF instead.",
    );
  }
  const count = Math.min(pages, source.getPageCount());
  const preview = await PDFDocument.create();
  const copied = await preview.copyPages(
    source,
    Array.from({ length: count }, (_, index) => index),
  );
  copied.forEach((page) => preview.addPage(page));
  preview.setTitle(source.getTitle() ?? report.name.replace(/\.pdf$/i, ""));
  const bytes = await preview.save();
  return { blob: new Blob([bytes as BlobPart], { type: "application/pdf" }), pages: count };
}

/** A JPEG of the report's first page, about 1000px wide, for the Publications card. */
export async function renderCover(report: File) {
  const [pdfjsLib, { default: workerUrl }] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjsLib.getDocument({ data: await report.arrayBuffer() });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 1000 / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) throw new Error("empty");
    return blob;
  } catch {
    throw new Error("Couldn't draw the first page as a cover. Upload a cover image instead.");
  } finally {
    void task.destroy();
  }
}

export async function uploadSigned(upload: SignedUpload, body: Blob, contentType: string) {
  const { error } = await supabase.storage
    .from(upload.bucket)
    .uploadToSignedUrl(upload.path, upload.token, body, { contentType });
  if (error) throw new Error(`Upload failed: ${error.message}`);
}
