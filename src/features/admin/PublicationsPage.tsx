import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  createPublicationUploadsFn,
  deletePublicationFn,
  movePublicationFn,
  savePublicationFn,
  setPublicationPublishedFn,
} from "@/features/admin/server-functions";
import {
  PUBLICATION_KINDS,
  SLUG,
  slugify,
  type AdminPublication,
  type SavePublicationInput,
  type UploadRole,
} from "@/features/admin/publications-contracts";
import { formatDate } from "@/features/admin/users-contracts";
import {
  MAX_MEDIA_BYTES,
  MAX_REPORT_BYTES,
  makePreviewPdf,
  renderCover,
  uploadSigned,
} from "@/features/admin/publication-files";
import { errorMessage } from "@/features/admin/admin-errors";
import { AdminDialog } from "@/features/admin/AdminDialog";
import { useFlash } from "@/features/admin/useFlash";

const PUBLIC_PATH = "/about/publications/";

export function PublicationsPage({ publications }: { publications: AdminPublication[] }) {
  const router = useRouter();
  const flash = useFlash();
  // null: closed, "new": create form, otherwise the report being edited.
  const [editing, setEditing] = useState<AdminPublication | "new" | null>(null);

  async function done(message: string) {
    setEditing(null);
    await router.invalidate();
    flash.show(message);
  }

  const live = publications.filter((item) => item.isPublished).length;

  return (
    <main className="admin-page">
      <header className="admin-heading admin-heading-row">
        <div>
          <span className="admin-eyebrow">Admin</span>
          <h1>Publications</h1>
          <p>Reports shown on About us → Publications. Drafts stay hidden until published.</p>
        </div>
        <button
          type="button"
          className="admin-button"
          aria-haspopup="dialog"
          onClick={() => setEditing("new")}
        >
          <Plus size={16} aria-hidden="true" />
          New publication
        </button>
      </header>

      <AdminDialog
        open={editing !== null}
        title={editing === "new" ? "New publication" : "Edit publication"}
        onClose={() => setEditing(null)}
      >
        {editing !== null ? (
          <PublicationForm
            key={editing === "new" ? "new" : editing.id}
            existing={editing === "new" ? null : editing}
            onDone={done}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </AdminDialog>

      {flash.banner}

      <div className="admin-stat-row">
        <div className="admin-stat">
          <strong>{live}</strong>
          <span>published</span>
        </div>
        <div className="admin-stat">
          <strong>{publications.length - live}</strong>
          <span>drafts</span>
        </div>
      </div>

      <section className="admin-card">
        {publications.length === 0 ? (
          <p className="admin-muted">
            No publications yet. Use <b>New publication</b> to upload the first report.
          </p>
        ) : (
          <ul className="admin-pub-list">
            {publications.map((item, index) => (
              <PublicationRow
                key={item.id}
                item={item}
                first={index === 0}
                last={index === publications.length - 1}
                onEdit={() => setEditing(item)}
                onDone={done}
              />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function PublicationRow({
  item,
  first,
  last,
  onEdit,
  onDone,
}: {
  item: AdminPublication;
  first: boolean;
  last: boolean;
  onEdit: () => void;
  onDone: (message: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      await onDone(message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="admin-pub-row" aria-busy={busy}>
      <img src={item.coverUrl} alt="" width={72} height={102} loading="lazy" />
      <div className="admin-pub-info">
        <div className="admin-pub-tags">
          <span className={`admin-pro-badge ${item.isPublished ? "pro" : "none"}`}>
            {item.isPublished ? "Published" : "Draft"}
          </span>
          <span>{item.kind}</span>
          {item.reportNumber ? <span>No. {item.reportNumber}</span> : null}
          <span>{formatDate(item.publishedOn)}</span>
        </div>
        <h2>{item.title}</h2>
        <small className="admin-muted">
          {PUBLIC_PATH}
          {item.slug} · {item.fileName} · preview:{" "}
          {item.previewPages ? `first ${item.previewPages} pages` : "uploaded PDF"} · updated{" "}
          {formatDate(item.updatedAt)} by {item.updatedBy}
        </small>
        {error ? (
          <p className="admin-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className="admin-pub-actions">
        <div className="admin-pub-move">
          <button
            type="button"
            className="admin-button secondary"
            aria-label={`Move "${item.title}" up`}
            disabled={busy || first}
            onClick={() =>
              run(
                () => movePublicationFn({ data: { id: item.id, direction: "up" } }),
                "Order updated.",
              )
            }
          >
            <ArrowUp size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="admin-button secondary"
            aria-label={`Move "${item.title}" down`}
            disabled={busy || last}
            onClick={() =>
              run(
                () => movePublicationFn({ data: { id: item.id, direction: "down" } }),
                "Order updated.",
              )
            }
          >
            <ArrowDown size={15} aria-hidden="true" />
          </button>
        </div>
        <button type="button" className="admin-button secondary" disabled={busy} onClick={onEdit}>
          <Pencil size={15} aria-hidden="true" />
          Edit
        </button>
        <button
          type="button"
          className="admin-button secondary"
          disabled={busy}
          onClick={() =>
            run(
              () =>
                setPublicationPublishedFn({
                  data: { id: item.id, isPublished: !item.isPublished },
                }),
              item.isPublished ? `"${item.title}" is now a draft.` : `"${item.title}" is live.`,
            )
          }
        >
          {item.isPublished ? (
            <EyeOff size={15} aria-hidden="true" />
          ) : (
            <Eye size={15} aria-hidden="true" />
          )}
          {item.isPublished ? "Unpublish" : "Publish"}
        </button>
        {item.isPublished ? (
          <a
            className="admin-button secondary"
            href={PUBLIC_PATH + item.slug}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink size={15} aria-hidden="true" />
            View
          </a>
        ) : null}
        {confirmDelete ? (
          <span className="admin-confirm">
            Delete for good?
            <button
              type="button"
              className="admin-button danger"
              disabled={busy}
              onClick={() =>
                run(
                  () => deletePublicationFn({ data: { id: item.id } }),
                  `"${item.title}" deleted.`,
                )
              }
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Delete
            </button>
            <button
              type="button"
              className="admin-button secondary"
              disabled={busy}
              onClick={() => setConfirmDelete(false)}
            >
              Keep
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="admin-button secondary"
            aria-label={`Delete "${item.title}"`}
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  );
}

type PreviewMode = "keep" | "auto" | "upload";
type CoverMode = "keep" | "page1" | "upload";

const today = () => new Date().toISOString().slice(0, 10);

function PublicationForm({
  existing,
  onDone,
  onCancel,
}: {
  existing: AdminPublication | null;
  onDone: (message: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [slug, setSlug] = useState(existing?.slug ?? "");
  // New reports take their link name from the title until the admin edits it.
  const [slugTouched, setSlugTouched] = useState(Boolean(existing));
  const [kind, setKind] = useState(existing?.kind ?? "Report");
  const [reportNumber, setReportNumber] = useState(existing?.reportNumber ?? "");
  const [summary, setSummary] = useState(existing?.summary ?? "");
  const [publishedOn, setPublishedOn] = useState(existing?.publishedOn ?? today());
  const [isPublished, setIsPublished] = useState(existing?.isPublished ?? false);
  const [report, setReport] = useState<File | null>(null);
  const [previewMode, setPreviewMode] = useState<PreviewMode>(existing ? "keep" : "auto");
  const [previewPages, setPreviewPages] = useState(existing?.previewPages ?? 3);
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [coverMode, setCoverMode] = useState<CoverMode>(existing ? "keep" : "page1");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const busy = Boolean(step);
  const kinds = PUBLICATION_KINDS.includes(kind as never)
    ? PUBLICATION_KINDS
    : [...PUBLICATION_KINDS, kind];

  function chooseReport(file: File | null) {
    setReport(file);
    // A new report PDF should normally come with a preview cut from it.
    if (file && previewMode === "keep") setPreviewMode("auto");
  }

  function check() {
    if (!SLUG.test(slug)) return "Link name: use lowercase letters, numbers and single dashes.";
    if (!existing && !report) return "Choose the report PDF.";
    if (report && report.size > MAX_REPORT_BYTES) return "The report PDF must be under 100 MB.";
    if ((previewMode === "auto" || coverMode === "page1") && !report && existing) {
      return "Choose the report PDF again to rebuild the preview or cover from it.";
    }
    if (previewMode === "upload" && !previewFile) return "Choose the preview PDF.";
    if (coverMode === "upload" && !coverFile) return "Choose the cover image.";
    for (const file of [previewFile, coverFile]) {
      if (file && file.size > MAX_MEDIA_BYTES) return `${file.name} must be under 25 MB.`;
    }
    return "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const problem = check();
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    try {
      // Build every file first, so a bad PDF fails before anything is uploaded.
      const files: { role: UploadRole; body: Blob; contentType: string }[] = [];
      let pages: number | null = null;
      if (report) files.push({ role: "file", body: report, contentType: "application/pdf" });
      if (previewMode === "auto" && report) {
        setStep("Making the free preview…");
        const preview = await makePreviewPdf(report, previewPages);
        pages = preview.pages;
        files.push({ role: "preview", body: preview.blob, contentType: "application/pdf" });
      } else if (previewMode === "upload" && previewFile) {
        files.push({ role: "preview", body: previewFile, contentType: "application/pdf" });
      }
      if (coverMode === "page1" && report) {
        setStep("Drawing the cover…");
        files.push({ role: "cover", body: await renderCover(report), contentType: "image/jpeg" });
      } else if (coverMode === "upload" && coverFile) {
        files.push({ role: "cover", body: coverFile, contentType: coverFile.type });
      }

      const paths: Partial<Record<UploadRole, string>> = {};
      if (files.length) {
        setStep("Uploading…");
        const uploads = await createPublicationUploadsFn({
          data: {
            slug,
            files: files.map(({ role, contentType }) => ({ role, contentType })),
          },
        });
        await Promise.all(
          uploads.map((upload) => {
            const file = files.find((f) => f.role === upload.role)!;
            paths[upload.role] = upload.path;
            return uploadSigned(upload, file.body, file.contentType);
          }),
        );
      }

      setStep("Saving…");
      const input: SavePublicationInput = {
        id: existing?.id ?? null,
        slug,
        title,
        kind,
        reportNumber,
        summary,
        publishedOn,
        isPublished,
        coverPath: paths.cover ?? null,
        previewPath: paths.preview ?? null,
        previewPages: pages,
        filePath: paths.file ?? null,
        fileName: report?.name ?? null,
      };
      const saved = await savePublicationFn({ data: input });
      await onDone(
        `"${saved.title}" ${existing ? "saved" : "added"}${saved.isPublished ? " and live on the site" : " as a draft"}.`,
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setStep("");
    }
  }

  return (
    <form className="admin-pub-form" onSubmit={submit} aria-busy={busy}>
      <fieldset disabled={busy}>
        <label>
          Title
          <input
            required
            maxLength={300}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
          />
        </label>
        <label>
          Link name
          <input
            required
            maxLength={80}
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
            aria-describedby="pub-slug-hint"
          />
          <small id="pub-slug-hint">
            {PUBLIC_PATH}
            {slug || "…"}
            {existing && slug !== existing.slug ? " — old links will stop working" : ""}
          </small>
        </label>
        <div className="admin-pub-form-row">
          <label>
            Type
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {kinds.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Report number
            <input
              maxLength={60}
              value={reportNumber}
              placeholder="e.g. GBW_08001"
              onChange={(e) => setReportNumber(e.target.value)}
            />
          </label>
          <label>
            Date
            <input
              type="date"
              required
              value={publishedOn}
              onChange={(e) => setPublishedOn(e.target.value)}
            />
          </label>
        </div>
        <label>
          Summary (optional, used for search engines and link previews)
          <textarea
            rows={3}
            maxLength={2000}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </label>

        <label>
          {existing ? "Replace report PDF (optional)" : "Report PDF"}
          <input
            type="file"
            accept="application/pdf"
            required={!existing}
            onChange={(e) => chooseReport(e.target.files?.[0] ?? null)}
          />
          <small>
            {existing ? `Current: ${existing.fileName}. ` : ""}Signed-in readers see and download
            the full PDF.
          </small>
        </label>

        <fieldset className="admin-pub-choice">
          <legend>Free preview for visitors who aren't signed in</legend>
          {existing ? (
            <label>
              <input
                type="radio"
                name="preview"
                checked={previewMode === "keep"}
                onChange={() => setPreviewMode("keep")}
              />
              Keep current preview
              {existing.previewPages ? ` (first ${existing.previewPages} pages)` : ""}
            </label>
          ) : null}
          <label>
            <input
              type="radio"
              name="preview"
              checked={previewMode === "auto"}
              onChange={() => setPreviewMode("auto")}
            />
            First
            <input
              type="number"
              className="admin-pub-pages"
              min={1}
              max={100}
              value={previewPages}
              aria-label="Preview pages"
              onChange={(e) => setPreviewPages(Math.max(1, Number(e.target.value) || 1))}
              onFocus={() => setPreviewMode("auto")}
            />
            pages of the report
          </label>
          <label>
            <input
              type="radio"
              name="preview"
              checked={previewMode === "upload"}
              onChange={() => setPreviewMode("upload")}
            />
            Upload my own preview PDF
          </label>
          {previewMode === "upload" ? (
            <input
              type="file"
              accept="application/pdf"
              aria-label="Preview PDF"
              onChange={(e) => setPreviewFile(e.target.files?.[0] ?? null)}
            />
          ) : null}
        </fieldset>

        <fieldset className="admin-pub-choice">
          <legend>Cover image</legend>
          {existing ? (
            <label>
              <input
                type="radio"
                name="cover"
                checked={coverMode === "keep"}
                onChange={() => setCoverMode("keep")}
              />
              Keep current cover
              <img src={existing.coverUrl} alt="" width={36} height={51} />
            </label>
          ) : null}
          <label>
            <input
              type="radio"
              name="cover"
              checked={coverMode === "page1"}
              onChange={() => setCoverMode("page1")}
            />
            Use page 1 of the report
          </label>
          <label>
            <input
              type="radio"
              name="cover"
              checked={coverMode === "upload"}
              onChange={() => setCoverMode("upload")}
            />
            Upload an image (JPG, PNG or WebP)
          </label>
          {coverMode === "upload" ? (
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Cover image"
              onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
            />
          ) : null}
        </fieldset>

        <label className="admin-pub-check">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
          />
          Show on the site (unticked saves a hidden draft)
        </label>
      </fieldset>

      {error ? (
        <p className="admin-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="admin-pro-form-actions">
        <button type="submit" className="admin-button" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {step || (existing ? "Save changes" : "Add publication")}
        </button>
        <button type="button" className="admin-button secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
