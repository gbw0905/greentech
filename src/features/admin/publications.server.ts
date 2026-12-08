import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  PUBLICATION_FILES_BUCKET,
  PUBLICATION_MEDIA_BUCKET,
} from "@/features/insights/publications";
import { mediaUrl, type PublicationRow } from "@/features/insights/publications.server";
import type { Admin } from "./admin-access.server";
import {
  downloadName,
  extensionFor,
  moveInput,
  moveItem,
  uploadRequestInput,
  type AdminPublication,
  type SavePublicationData,
  type SignedUpload,
  type UploadRequestInput,
} from "./publications-contracts";

const MIGRATION_HINT = "is migration 20261208120000_publications applied?";

function toAdminPublication(row: PublicationRow): AdminPublication {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    kind: row.kind,
    reportNumber: row.report_number,
    summary: row.summary,
    publishedOn: row.published_on,
    isPublished: row.is_published,
    sortOrder: row.sort_order,
    coverUrl: mediaUrl(row.cover_path),
    previewUrl: mediaUrl(row.preview_path),
    previewPages: row.preview_pages,
    fileName: row.file_name,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

/** Every report, drafts included, in the order the public site shows them. */
async function orderedRows() {
  const { data, error } = await supabaseAdmin
    .from("publications")
    .select("*")
    .order("sort_order")
    .order("published_on", { ascending: false });
  if (error) throw new Error(`Could not load publications (${MIGRATION_HINT}): ${error.message}`);
  return data;
}

async function rowById(id: string) {
  const { data, error } = await supabaseAdmin
    .from("publications")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the publication: ${error.message}`);
  if (!data) throw new Error("This publication no longer exists.");
  return data;
}

export async function listAdminPublications() {
  return (await orderedRows()).map(toAdminPublication);
}

/** Signed upload links so the browser sends files straight to storage, past the server's size limit. */
export async function createPublicationUploads(input: UploadRequestInput): Promise<SignedUpload[]> {
  const { slug, files } = uploadRequestInput.parse(input);
  return Promise.all(
    files.map(async ({ role, contentType }) => {
      const bucket = role === "file" ? PUBLICATION_FILES_BUCKET : PUBLICATION_MEDIA_BUCKET;
      const path = `${slug}/${randomUUID()}.${extensionFor(contentType)}`;
      const { data, error } = await supabaseAdmin.storage.from(bucket).createSignedUploadUrl(path);
      if (error)
        throw new Error(`Could not prepare the upload (${MIGRATION_HINT}): ${error.message}`);
      return { role, bucket, path, token: data.token };
    }),
  );
}

async function requireUploaded(bucket: string, path: string) {
  const { data, error } = await supabaseAdmin.storage.from(bucket).exists(path);
  if (error || !data) throw new Error("An uploaded file is missing. Upload it again.");
}

/** Removes files that no report uses any more. A failure only leaves an orphan file behind. */
async function removeFiles(bucket: string, paths: (string | null | undefined)[]) {
  const unused = paths.filter((path): path is string => Boolean(path));
  if (!unused.length) return;
  const { error } = await supabaseAdmin.storage.from(bucket).remove(unused);
  if (error) console.warn(`[publications] Could not remove old files: ${error.message}`);
}

function friendlySaveError(error: { code?: string; message: string }) {
  if (error.code === "23505") return new Error("Another publication already uses this link name.");
  return new Error(`Could not save the publication: ${error.message}`);
}

/** `data` is already validated by savePublicationFn. */
export async function savePublication(data: SavePublicationData, admin: Admin) {
  const uploads: [string, string | null][] = [
    [PUBLICATION_MEDIA_BUCKET, data.coverPath],
    [PUBLICATION_MEDIA_BUCKET, data.previewPath],
    [PUBLICATION_FILES_BUCKET, data.filePath],
  ];
  for (const [bucket, path] of uploads) if (path) await requireUploaded(bucket, path);

  const fields = {
    slug: data.slug,
    title: data.title,
    kind: data.kind,
    report_number: data.reportNumber,
    summary: data.summary,
    published_on: data.publishedOn,
    is_published: data.isPublished,
    updated_by: admin.email,
    updated_at: new Date().toISOString(),
  };

  if (!data.id) {
    if (!data.coverPath || !data.previewPath || !data.filePath) {
      throw new Error("Add the report PDF before saving.");
    }
    // New reports go to the top of the list.
    const rows = await orderedRows();
    const first = rows[0]?.sort_order ?? 1;
    const { data: row, error } = await supabaseAdmin
      .from("publications")
      .insert({
        ...fields,
        sort_order: first - 1,
        cover_path: data.coverPath,
        preview_path: data.previewPath,
        preview_pages: data.previewPages,
        file_path: data.filePath,
        file_name: downloadName(data.fileName ?? data.slug),
        created_by: admin.email,
      })
      .select("*")
      .single();
    if (error) throw friendlySaveError(error);
    return toAdminPublication(row);
  }

  const before = await rowById(data.id);
  const { data: row, error } = await supabaseAdmin
    .from("publications")
    .update({
      ...fields,
      ...(data.coverPath ? { cover_path: data.coverPath } : {}),
      ...(data.previewPath
        ? { preview_path: data.previewPath, preview_pages: data.previewPages }
        : {}),
      ...(data.filePath
        ? { file_path: data.filePath, file_name: downloadName(data.fileName ?? data.slug) }
        : {}),
    })
    .eq("id", data.id)
    .select("*")
    .single();
  if (error) throw friendlySaveError(error);

  await removeFiles(PUBLICATION_MEDIA_BUCKET, [
    data.coverPath && before.cover_path,
    data.previewPath && before.preview_path,
  ]);
  await removeFiles(PUBLICATION_FILES_BUCKET, [data.filePath && before.file_path]);
  return toAdminPublication(row);
}

export async function setPublished(id: string, isPublished: boolean, admin: Admin) {
  const { error } = await supabaseAdmin
    .from("publications")
    .update({
      is_published: isPublished,
      updated_by: admin.email,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw new Error(`Could not update the publication: ${error.message}`);
}

export async function deletePublication(id: string) {
  const row = await rowById(id);
  const { error } = await supabaseAdmin.from("publications").delete().eq("id", id);
  if (error) throw new Error(`Could not delete the publication: ${error.message}`);
  await removeFiles(PUBLICATION_MEDIA_BUCKET, [row.cover_path, row.preview_path]);
  await removeFiles(PUBLICATION_FILES_BUCKET, [row.file_path]);
}

/** Swaps a report with its neighbour and renumbers the list 0, 1, 2… in the new order. */
export async function movePublication(input: { id: string; direction: "up" | "down" }) {
  const { id, direction } = moveInput.parse(input);
  const rows = await orderedRows();
  const moved = moveItem(
    rows,
    rows.findIndex((row) => row.id === id),
    direction,
  );
  const changed = moved
    .map((row, index) => ({ id: row.id, sort_order: index, was: row.sort_order }))
    .filter((row) => row.sort_order !== row.was);
  for (const row of changed) {
    const { error } = await supabaseAdmin
      .from("publications")
      .update({ sort_order: row.sort_order })
      .eq("id", row.id);
    if (error) throw new Error(`Could not reorder publications: ${error.message}`);
  }
}
