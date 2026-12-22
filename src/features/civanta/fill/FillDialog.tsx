import { Link } from "@tanstack/react-router";
import { FileText, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { capture } from "@/features/analytics/client";
import { pathwayLabel } from "@/features/inspector/checklist";
import {
  documentType,
  type DocumentType,
  type InspectorRecord,
} from "@/features/inspector/contracts";
import { requestReadings, ReadingUnavailable } from "@/features/inspector/read-with-ai";
import { aiLimit } from "@/features/inspector/readings";
import { usePremium } from "@/features/premium/hooks/usePremium";
import { FillReview, type FilledValues } from "./FillReview";
import { PROGRAM, type FormValues } from "./values";
import "@/features/inspector/inspector.css";
import "./fill.css";

/** What the Calculator says when the member presses "Fill from documents". */
export interface FillRequest {
  id: number;
  plantId: string;
  pathwayId: string;
  form: FormValues;
  /** The form was filled by "Load example". */
  example: boolean;
}

export interface AddedFile {
  id: string;
  file: File;
  type: DocumentType;
  status: "waiting" | "reading" | "read" | "failed";
  problem?: string;
}

/** Enough to finish a year of bills quickly without reaching the limit per minute. */
const SCANS_AT_ONCE = 3;

/**
 * Reads bills into the Calculator's inputs. The files and figures stay in this page's memory,
 * and nothing reaches the form until the member has checked it.
 */
export function FillDialog({
  request,
  onUse,
}: {
  request: FillRequest;
  /** Resolves to false when the form has changed since the dialog opened. */
  onUse: (request: FillRequest, filled: FilledValues) => Promise<boolean>;
}) {
  const { pathwayId } = request;
  const access = usePremium();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const stopper = useRef<AbortController | null>(null);
  const [uploads, setUploads] = useState<AddedFile[]>([]);
  const [records, setRecords] = useState<InspectorRecord[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [request]);
  useEffect(() => () => stopper.current?.abort(), []);
  useEffect(() => {
    heading.current?.focus();
  }, [reviewing]);

  const scanning = uploads.some(({ status }) => status === "reading");
  const unread = uploads.filter(({ status }) => status === "waiting" || status === "failed");
  const names = useMemo(
    () => new Map(uploads.map(({ id, file }) => [id, file.name] as const)),
    [uploads],
  );

  function addFiles(files: File[]) {
    const refused: string[] = [];
    const added: AddedFile[] = [];
    for (const file of files) {
      const type = documentType(file.name);
      const same = ({ file: other }: AddedFile) =>
        other.name === file.name && other.size === file.size;
      const reason = !type
        ? "Use a PDF, Excel, CSV or photo."
        : !file.size
          ? "This file is empty."
          : [...uploads, ...added].some(same)
            ? "Already added."
            : aiLimit({ type, size: file.size });
      if (reason) refused.push(`${file.name}: ${reason}`);
      else added.push({ id: crypto.randomUUID(), file, type: type!, status: "waiting" });
    }
    setUploads((current) => [...current, ...added]);
    setProblems(refused);
  }

  function removeFile(id: string) {
    setUploads((current) => current.filter((upload) => upload.id !== id));
    setRecords((current) => current.filter((record) => record.documentId !== id));
  }

  async function scan() {
    if (scanning || !agreed) return;
    const stop = new AbortController();
    stopper.current = stop;
    const queue = [...unread];
    const failures = new Set<string>();
    const mark = (id: string, change: Partial<AddedFile>) =>
      setUploads((current) =>
        current.map((upload) => (upload.id === id ? { ...upload, ...change } : upload)),
      );
    setProblems([]);
    let found = records.length;
    const work = async () => {
      for (let upload = queue.shift(); upload; upload = queue.shift()) {
        const { id, file, type } = upload;
        mark(id, { status: "reading" });
        try {
          const readings = await requestReadings(
            { name: file.name, type, size: file.size, contents: file },
            { pathwayId, program: PROGRAM },
            stop.signal,
          );
          if (stop.signal.aborted) return;
          found += readings.length;
          setRecords((current) => [
            ...current,
            ...readings.map((reading, index) => ({
              ...reading,
              id: `${id}-${index}`,
              documentId: id,
              origin: "ai" as const,
            })),
          ]);
          mark(id, { status: "read" });
        } catch (error) {
          if (stop.signal.aborted) return;
          const reason = error instanceof Error ? error.message : "Not read.";
          if (error instanceof ReadingUnavailable) {
            queue.length = 0;
            failures.add(reason);
            mark(id, { status: "waiting" });
          } else mark(id, { status: "failed", problem: reason });
        }
      }
    };
    await Promise.all(Array.from({ length: SCANS_AT_ONCE }, work));
    if (stop.signal.aborted) return;
    setProblems([...failures]);
    if (found && !failures.size) setReviewing(true);
  }

  async function use(filled: FilledValues) {
    if (!(await onUse(request, filled))) return false;
    capture("civanta_documents_filled", {
      feature: "civanta",
      pathway_id: pathwayId,
      file_count: uploads.length,
      filled_count: Object.keys(filled.values).length,
    });
    dialog.current?.close();
    return true;
  }

  const done = uploads.filter(({ status }) => status === "read" || status === "failed").length;
  const nothing = !scanning && uploads.length > 0 && !unread.length && !records.length;

  return (
    <dialog
      ref={dialog}
      className="inspector fill-dialog"
      aria-labelledby="fill-title"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (access.premium && !reviewing && !scanning) addFiles([...event.dataTransfer.files]);
      }}
    >
      <header>
        <div>
          <h2 id="fill-title" ref={heading} tabIndex={-1}>
            {reviewing ? "Check the values" : "Fill from documents"}
          </h2>
          <p className="inspector-muted">{pathwayLabel(pathwayId)}</p>
        </div>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      {reviewing ? (
        <FillReview
          request={request}
          records={records}
          setRecords={setRecords}
          names={names}
          failed={uploads.filter(({ status }) => status === "failed")}
          onBack={() => setReviewing(false)}
          onUse={use}
        />
      ) : access.loading ? (
        <div className="fill-body" aria-busy="true" />
      ) : !access.premium ? (
        <>
          <div className="fill-body">
            <p>
              Upload your bills and production records, and AI reads the figures. You check every
              value before it goes into the form.
            </p>
            <p className="inspector-muted">This is a CIVanta Pro feature.</p>
          </div>
          <footer>
            <button
              type="button"
              className="inspector-button secondary"
              onClick={() => dialog.current?.close()}
            >
              Type the values instead
            </button>
            <Link to={access.signedIn ? "/pricing" : "/auth"} className="inspector-button">
              {access.signedIn ? "Get Pro" : "Sign in"}
            </Link>
          </footer>
        </>
      ) : (
        <>
          <div className="fill-body">
            <p>
              Add the records of one period: fuel production, gas, electricity and feedstock. The
              production record matters most, because the other inputs are per MJ of fuel.
            </p>
            <div
              className="fill-drop"
              data-filled={uploads.length > 0 || undefined}
              data-dragging={dragging || undefined}
            >
              <Upload size={22} aria-hidden="true" />
              <strong>Drop files here</strong>
              <small>PDF, Excel, CSV or photo. 4 MB max per file.</small>
              <input
                ref={picker}
                type="file"
                multiple
                hidden
                accept=".pdf,.png,.jpg,.jpeg,.heic,.heif,.xlsx,.csv"
                onChange={(event) => {
                  const chosen = [...(event.target.files ?? [])];
                  event.target.value = "";
                  addFiles(chosen);
                }}
              />
              <button
                type="button"
                className="inspector-button secondary"
                disabled={scanning}
                onClick={() => picker.current?.click()}
              >
                Choose files
              </button>
            </div>
            {problems.length > 0 && (
              <div className="inspector-problem" role="alert">
                <div>
                  {problems.map((problem) => (
                    <p key={problem}>{problem}</p>
                  ))}
                </div>
              </div>
            )}
            {nothing && (
              <p className="inspector-note" role="status">
                No usable figures were found in these files. Add others, or type the values.
              </p>
            )}
            {uploads.length > 0 && (
              <ul className="fill-files" aria-label="Files">
                {uploads.map(({ id, file, status, problem }) => {
                  const count = records.filter((record) => record.documentId === id).length;
                  return (
                    <li key={id}>
                      <FileText size={18} aria-hidden="true" />
                      <span>
                        {file.name}
                        {status === "failed" && <small className="fill-bad">{problem}</small>}
                      </span>
                      <small>
                        {status === "reading"
                          ? "Reading…"
                          : status === "read"
                            ? count
                              ? `${count} ${count === 1 ? "figure" : "figures"}`
                              : "Nothing found"
                            : status === "failed"
                              ? "Not read"
                              : ""}
                      </small>
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        disabled={scanning}
                        onClick={() => removeFile(id)}
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <span className="sr-only" role="status">
              {scanning ? `Read ${done} of ${uploads.length} files` : ""}
            </span>
          </div>
          <footer>
            {unread.length > 0 && (
              <label className="fill-check fill-consent">
                <input
                  type="checkbox"
                  checked={agreed}
                  disabled={scanning}
                  onChange={(event) => setAgreed(event.target.checked)}
                />
                <span>
                  I may share these documents with an outside AI service, which reads the figures.
                  Global Bioenergy Watch does not store them.
                </span>
              </label>
            )}
            {records.length > 0 && !scanning && (
              <button
                type="button"
                className={`inspector-button ${unread.length ? "secondary" : ""}`}
                onClick={() => setReviewing(true)}
              >
                Check the values
              </button>
            )}
            {(unread.length > 0 || scanning || !records.length) && (
              <button
                type="button"
                className="inspector-button"
                disabled={scanning || !agreed || !unread.length}
                onClick={() => void scan()}
              >
                {scanning
                  ? `Read ${done} of ${uploads.length}…`
                  : unread.length > 1
                    ? `Scan ${unread.length} files`
                    : "Scan file"}
              </button>
            )}
          </footer>
        </>
      )}
    </dialog>
  );
}
