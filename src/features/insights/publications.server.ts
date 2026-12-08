import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  PUBLICATION_FILES_BUCKET,
  PUBLICATION_MEDIA_BUCKET,
  type Publication,
} from "./publications";

export type PublicationRow = Database["public"]["Tables"]["publications"]["Row"];

/** How long a signed link to a full report stays valid. */
const SIGNED_LINK_SECONDS = 10 * 60;

export function mediaUrl(path: string) {
  return supabaseAdmin.storage.from(PUBLICATION_MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

export function toPublication(row: PublicationRow): Publication {
  return {
    slug: row.slug,
    title: row.title,
    kind: row.kind,
    reportNumber: row.report_number,
    summary: row.summary,
    publishedOn: row.published_on,
    cover: mediaUrl(row.cover_path),
    previewPdf: mediaUrl(row.preview_path),
    previewPages: row.preview_pages,
  };
}

/** Site order: the admin's order first, newest first within the same position. */
export async function listPublishedPublications(): Promise<Publication[]> {
  const { data, error } = await supabaseAdmin
    .from("publications")
    .select("*")
    .eq("is_published", true)
    .order("sort_order")
    .order("published_on", { ascending: false });
  if (error) throw new Error(`Could not load publications: ${error.message}`);
  return data.map(toPublication);
}

async function publishedRow(slug: string) {
  const { data, error } = await supabaseAdmin
    .from("publications")
    .select("*")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  if (error) throw new Error(`Could not load the publication: ${error.message}`);
  return data;
}

export async function publishedPublication(slug: string): Promise<Publication | null> {
  const row = await publishedRow(slug);
  return row ? toPublication(row) : null;
}

/** Short-lived link to the full PDF of a published report, or null if there is no such report. */
export async function fullReportLink(slug: string, download: boolean) {
  const row = await publishedRow(slug);
  if (!row) return null;
  const { data, error } = await supabaseAdmin.storage
    .from(PUBLICATION_FILES_BUCKET)
    .createSignedUrl(
      row.file_path,
      SIGNED_LINK_SECONDS,
      download ? { download: row.file_name } : {},
    );
  if (error) throw new Error(`Could not sign the report link: ${error.message}`);
  return data.signedUrl;
}
