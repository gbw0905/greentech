import { useMutation, useQuery } from "@tanstack/react-query";
import { Pencil, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { InputCheck } from "../check";
import { checklistFor, unitsFor, type ChecklistItem } from "../checklist";
import {
  hasExamples,
  recordInputSchema,
  type InspectorDocument,
  type InspectorFileDetail,
  type InspectorRecord,
} from "../contracts";
import { documentName, formatMonths, parseNumber } from "../format";
import {
  addDocument,
  addExamples,
  agreeToAi,
  loadDocument,
  removeDocument,
  removeAllDocuments,
  removeRecord,
  saveRecord,
} from "../store";
import { needsWork } from "../steps";
import { clearDraft, hasDraft, useDraft } from "../use-draft";
import { readWithAi, ReadingUnavailable } from "../read-with-ai";
import { aiLimit } from "../readings";
import { DocumentPreview } from "./DocumentPreview";
import { FiguresTable } from "./FiguresTable";
import { Problem } from "./InspectorShell";
import { ScanAgain, ScanPanel, type Scan } from "./ScanPanel";
import { DocumentSkeleton } from "./Skeleton";

/** Enough to finish a year of bills quickly without reaching the limit per minute. */
const SCANS_AT_ONCE = 3;

export function EvidenceStep({
  detail,
  checks,
  startRecordId,
  refresh,
  onDone,
}: {
  detail: InspectorFileDetail;
  checks: InputCheck[];
  /** The figure another step asked to see. */
  startRecordId: string | null;
  refresh: () => Promise<unknown>;
  onDone: () => void;
}) {
  const { file, documents, records } = detail;
  const [selectedId, openDocument] = useState<string | null>(
    () => records.find((record) => record.id === startRecordId)?.documentId ?? null,
  );
  /** The figure to show first when a document is opened from the table or another step. */
  const [startId, setStartId] = useState(startRecordId);
  /** That figure opens ready to edit. */
  const [startEditing, setStartEditing] = useState(false);
  /** The document the member is asked about before it is deleted, or "all". */
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const setSelectedId = (id: string | null) => {
    openDocument(id);
    setStartId(null);
    setStartEditing(false);
  };
  const [view, setView] = useState<"documents" | "figures">("documents");
  /** The lifecycle stage open in "All figures", kept while a figure is edited. */
  const [stage, setStage] = useState(0);
  const [progress, setProgress] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const flags = new Map<string, string>(
    checks.flatMap((check) => [
      ...check.outsideIds.map((id) => [id, "Outside period"] as const),
      ...check.overlapIds.map((id) => [id, "Counted twice"] as const),
      ...check.duplicateIds.map((id) => [id, "Duplicate"] as const),
    ]),
  );
  const [agreed, setAgreed] = useState(false);
  const agreedBefore = file.aiConsentAt !== undefined;
  const [scanning, setScanning] = useState({ ids: new Set<string>(), done: 0, total: 0 });
  const recordsOf = (id: string) => records.filter((record) => record.documentId === id);
  const unfinished = documents.filter((document) => needsWork(detail, document));
  const selected =
    documents.find((document) => document.id === selectedId) ??
    unfinished[0] ??
    documents.find((document) => recordsOf(document.id).some((record) => flags.has(record.id))) ??
    documents[0];

  /** Every repeated figure, with the one it repeats. */
  const repeats = checks.flatMap((check) =>
    Object.entries(check.duplicateOf).map(([copyId, firstId]) => ({
      check,
      copy: records.find((record) => record.id === copyId)!,
      first: records.find((record) => record.id === firstId)!,
    })),
  );

  // Keeps the open document visible in its own list without moving the page.
  const list = useRef<HTMLUListElement>(null);
  const openId = selected?.id;
  useEffect(() => {
    const row = list.current?.querySelector("[aria-current]")?.getBoundingClientRect();
    if (!list.current || !row) return;
    const box = list.current.getBoundingClientRect();
    if (row.top < box.top || row.bottom > box.bottom)
      list.current.scrollBy({ top: row.top - box.top - box.height / 3 });
    if (row.left < box.left || row.right > box.right)
      list.current.scrollBy({ left: row.left - box.left - box.width / 3 });
  }, [openId, view]);

  function duplicateLabel(documentId: string) {
    const repeat = repeats.find(({ copy }) => copy.documentId === documentId)!;
    if (repeat.first.documentId === documentId) return "Duplicate";
    const number = documents.findIndex(({ id }) => id === repeat.first.documentId) + 1;
    return `Duplicate of ${number}`;
  }
  async function addFiles(files: File[]) {
    if (!files.length || progress) return;
    setProgress(files.length > 1 ? `Adding ${files.length} files…` : "Adding file…");
    const failures: string[] = [];
    for (const item of files) {
      try {
        const added = await addDocument(file.id, item);
        if (item === files[0]) setSelectedId(added.id);
      } catch (error) {
        failures.push(`${item.name}: ${error instanceof Error ? error.message : "Not added."}`);
      }
    }
    await refresh();
    setProblems(failures);
    setProgress("");
  }
  async function deleteDocument(id: string) {
    setProblems([]);
    try {
      await removeDocument(file.id, id);
      if (id === selected?.id) setSelectedId(null);
    } catch (error) {
      setProblems([error instanceof Error ? error.message : "The file could not be deleted."]);
    }
    setDeletingId(null);
    await refresh();
  }

  const unread = unfinished.filter((document) => aiLimit(document) === null);
  async function scanFiles(targets: InspectorDocument[]) {
    if (progress || !(agreed || agreedBefore)) return;
    setProblems([]);
    if (!agreedBefore) await agreeToAi(file.id);
    const total = targets.length;
    const queue = [...targets];
    const failures = new Set<string>();
    let done = 0;
    const show = () => {
      setProgress(total === 1 ? "Scanning…" : `Scanned ${done} of ${total}`);
    };
    setScanning({ ids: new Set(targets.map(({ id }) => id)), done, total });
    show();
    const work = async () => {
      for (let document = queue.shift(); document; document = queue.shift()) {
        const { id, name } = document;
        try {
          await readWithAi(file, document);
          await refresh();
        } catch (error) {
          const reason = error instanceof Error ? error.message : "Not read.";
          if (error instanceof ReadingUnavailable) {
            failures.add(reason);
            queue.length = 0;
          } else failures.add(`${name}: ${reason}`);
        }
        done += 1;
        setScanning(({ ids }) => ({ ids: new Set([...ids].filter((x) => x !== id)), done, total }));
        show();
      }
    };
    await Promise.all(Array.from({ length: SCANS_AT_ONCE }, work));
    setScanning({ ids: new Set(), done: 0, total: 0 });
    setProblems([...failures]);
    setProgress("");
  }
  const scan: Scan = {
    unread,
    waiting: scanning.ids,
    done: scanning.done,
    total: scanning.total,
    busy: progress !== "",
    agreed: agreed || agreedBefore,
    agreedBefore,
    agree: setAgreed,
    start: (targets) => void scanFiles(targets),
  };
  const left = unfinished.length;
  /** Every file has been scanned or entered, so the next screen is complete. */
  const ready = left === 0 && records.length > 0 && !progress;

  async function changeAll(work: typeof addExamples, message: string) {
    setDeletingId(null);
    setProgress(message);
    try {
      await work(file.id);
      clearDraft(`setup:${file.id}`); // Its dates may have changed.
      setSelectedId(null);
      setProblems([]);
    } catch (error) {
      setProblems([error instanceof Error ? error.message : "The files could not be changed."]);
    }
    await refresh();
    setProgress("");
  }

  const showing = records.length ? view : "documents";
  const bar = documents.length > 0 && (
    <div className="inspector-topbar">
      <div className="inspector-choice" role="group" aria-label="View">
        <button
          type="button"
          aria-pressed={showing === "documents"}
          onClick={() => setView("documents")}
        >
          Documents
        </button>
        <button
          type="button"
          aria-pressed={showing === "figures"}
          disabled={!records.length}
          onClick={() => setView("figures")}
        >
          All figures ({records.length})
        </button>
      </div>
      {left > 0 && (
        <span id="inspector-left" className="inspector-muted">
          {left} {left === 1 ? "file" : "files"} left to scan
        </span>
      )}
      <button
        type="button"
        className="inspector-button next"
        disabled={!ready}
        aria-describedby={left > 0 ? "inspector-left" : undefined}
        onClick={() => (showing === "documents" ? setView("figures") : onDone())}
      >
        {showing === "documents" ? "Continue to All figures" : "Continue to Check"}
      </button>
    </div>
  );
  if (showing === "figures")
    return (
      <>
        {bar}
        <FiguresTable
          detail={detail}
          checks={checks}
          flags={flags}
          stage={stage}
          onStage={setStage}
          onEdit={(record) => {
            openDocument(record.documentId);
            setStartId(record.id);
            setStartEditing(true);
            setView("documents");
          }}
        />
      </>
    );

  return (
    <>
      {bar}
      <div
        className="inspector-evidence"
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          // Moving between the parts inside is not leaving.
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(false);
          void addFiles([...event.dataTransfer.files]);
        }}
      >
        <section
          className="inspector-card inspector-documents"
          aria-label="Documents"
          data-filled={documents.length > 0 || undefined}
        >
          {dragging && (
            <div className="inspector-dropping" aria-hidden="true">
              <Upload size={22} />
              Drop files here
            </div>
          )}
          <div className="inspector-drop">
            <strong>
              {documents.length ? "Drop more files" : "Drop bills, invoices or records"}
            </strong>
            <small>PDF, Excel, CSV or photo. 4 MB max per file.</small>
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              accept=".pdf,.png,.jpg,.jpeg,.heic,.heif,.xlsx,.xls,.csv"
              onChange={(event) => {
                const chosen = [...(event.target.files ?? [])];
                event.target.value = "";
                void addFiles(chosen);
              }}
            />
            <button
              type="button"
              className="inspector-button"
              disabled={progress !== ""}
              onClick={() => picker.current?.click()}
            >
              {progress || "Choose files"}
            </button>
            {!documents.length && (
              <>
                <button
                  type="button"
                  className="inspector-button secondary"
                  disabled={progress !== ""}
                  onClick={() => void changeAll(addExamples, "Loading example files…")}
                >
                  Load example files
                </button>
                {file.pathwayId !== "ethanol-corn" && (
                  <small>
                    The examples are from a corn ethanol plant, so this file changes to that
                    pathway. Remove all to change it back.
                  </small>
                )}
              </>
            )}
            <span className="sr-only" role="status">
              {progress}
            </span>
          </div>
          {documents.length > 0 &&
            (deletingId === "all" ? (
              <DeleteAsk
                question={
                  documents.length === 1
                    ? "Delete the file and its figures?"
                    : `Delete all ${documents.length} files and their figures?`
                }
                action="Delete all"
                onDelete={() => void changeAll(removeAllDocuments, "Removing files…")}
                onKeep={() => setDeletingId(null)}
              />
            ) : (
              <div className="inspector-total">
                <p>
                  <strong>
                    {documents.length} {documents.length === 1 ? "document" : "documents"}
                  </strong>
                </p>
                <button
                  type="button"
                  className="inspector-remove-all"
                  disabled={progress !== ""}
                  onClick={() => setDeletingId("all")}
                >
                  <Trash2 size={15} aria-hidden="true" /> Remove all
                </button>
              </div>
            ))}
          {hasExamples(detail) && (
            <p className="inspector-example">
              Fictional example files.
              {file.setupBeforeExamples && " The pathway was changed to match them."}
              {file.periodBeforeExamples && " The reporting period was changed to match them."}
            </p>
          )}
          {problems.length > 0 && (
            <ul className="inspector-problem" role="alert">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
          <ul ref={list} className="inspector-document-list">
            {documents.map((document, index) => {
              const own = recordsOf(document.id);
              const flag = own.map((record) => flags.get(record.id)).find(Boolean);
              const waiting = scanning.ids.has(document.id);
              const [label, tone] = waiting
                ? ["Scanning", "busy"]
                : !own.length
                  ? [
                      document.nothingFound
                        ? "No figures"
                        : aiLimit(document)
                          ? "Add figures"
                          : "Not scanned",
                      "warn",
                    ]
                  : flag
                    ? [
                        // Says where the other copy is, so it does not have to be hunted for.
                        flag === "Duplicate" ? duplicateLabel(document.id) : flag,
                        "bad",
                      ]
                    : own.every((record) => record.origin === "manual")
                      ? ["Entered", "ok"]
                      : ["Scanned", "ok"];
              const inputs = [...new Set(own.map((record) => record.inputKey))]
                .map((key) => checks.find((check) => check.key === key)?.label)
                .join(", ");
              if (deletingId === document.id)
                return (
                  <li key={document.id}>
                    <DeleteAsk
                      question={own.length ? "Delete file and its figures?" : "Delete this file?"}
                      name={document.name}
                      action="Delete"
                      onDelete={() => void deleteDocument(document.id)}
                      onKeep={() => setDeletingId(null)}
                    />
                  </li>
                );
              return (
                <li key={document.id}>
                  <button
                    type="button"
                    aria-current={document.id === selected?.id || undefined}
                    onClick={() => setSelectedId(document.id)}
                  >
                    <span className="inspector-number" aria-label={`Document ${index + 1}`}>
                      {index + 1}
                    </span>
                    <span className="name">
                      <strong>{document.name}</strong>
                      <small>
                        {inputs ||
                          (document.nothingFound ? "AI found nothing to use" : "No figures yet")}
                      </small>
                    </span>{" "}
                    <span className={`inspector-status ${tone}`}>{label}</span>
                  </button>
                  <button
                    type="button"
                    className="inspector-delete"
                    aria-label={`Delete ${document.name}`}
                    title="Delete file"
                    disabled={progress !== ""}
                    onClick={() => setDeletingId(document.id)}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        {repeats
          .filter(({ copy, first }) => [copy, first].some((r) => r.documentId === selected?.id))
          .map(({ check, copy, first }) => {
            const other = copy.documentId === selected!.id ? first : copy;
            return (
              <div key={copy.id} className="inspector-repeat" role="status">
                <p>
                  <strong>
                    Duplicate: {check.label}, {formatMonths(copy.periodStart, copy.periodEnd)}
                  </strong>
                  {other.documentId === selected!.id
                    ? "This file holds the same figure twice."
                    : `The same figure is also in ${documentName(documents, other.documentId)}.`}{" "}
                  {check.explanation
                    ? "You explained it in Check."
                    : "Remove one copy, or explain in Check why both count."}
                </p>
                {other.documentId !== selected!.id && (
                  <button
                    type="button"
                    className="inspector-button secondary"
                    onClick={() => setSelectedId(other.documentId)}
                  >
                    Open that file
                  </button>
                )}
              </div>
            );
          })}
        {selected ? (
          <DocumentReview
            key={`${selected.id}:${startId ?? ""}`}
            startId={startId}
            startEditing={startEditing}
            document={selected}
            scan={scan}
            records={recordsOf(selected.id)}
            detail={detail}
            refresh={refresh}
          />
        ) : (
          <div className="inspector-card inspector-empty inspector-evidence-empty">
            <strong>No documents yet</strong>
            <p>
              Add bills, production records and invoices, or load the example files to see how it
              works. Each document opens here beside the figures taken from it.
            </p>
          </div>
        )}
      </div>
    </>
  );
}

function DeleteAsk({
  question,
  name,
  action,
  onDelete,
  onKeep,
}: {
  question: string;
  name?: string;
  action: string;
  onDelete: () => void;
  onKeep: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    box.current?.querySelector<HTMLElement>(".secondary")?.focus({ preventScroll: true });
  }, []);
  return (
    <div ref={box} className="inspector-delete-ask" role="group" aria-label={question}>
      <strong>{question}</strong>
      {name && <small title={name}>{name}</small>}
      <div>
        <button type="button" className="inspector-button danger" onClick={onDelete}>
          {action}
        </button>
        <button type="button" className="inspector-button secondary" onClick={onKeep}>
          Keep
        </button>
      </div>
    </div>
  );
}

function DocumentReview({
  document,
  scan,
  startId,
  startEditing,
  records,
  detail,
  refresh,
}: {
  document: InspectorDocument;
  scan: Scan;
  startId: string | null;
  startEditing: boolean;
  records: InspectorRecord[];
  detail: InspectorFileDetail;
  refresh: () => Promise<unknown>;
}) {
  // undefined follows the first reading, which may arrive after this opens; null is a new one.
  const [chosenId, setCurrentId] = useState<string | null | undefined>(
    startId ?? (hasDraft(`${document.id}:new`) ? null : undefined),
  );
  // Scanning again replaces the figures, so a chosen one may be gone.
  const currentId =
    chosenId === null
      ? null
      : ((records.find((record) => record.id === chosenId) ?? records[0])?.id ?? null);
  const [added, setAdded] = useState(0);
  /** The figure that was open before "Add new". */
  const [previousId, setPreviousId] = useState<string>();
  const current = records.find((record) => record.id === currentId) ?? null;
  const [editingId, setEditingId] = useState(startEditing ? startId : null);
  const editing = !current || editingId === current.id || hasDraft(`${document.id}:${current.id}`);

  const content = useQuery({
    queryKey: ["inspector-document", document.id],
    queryFn: () => loadDocument(document.id),
    staleTime: Infinity,
    gcTime: 5 * 60_000,
  });
  const page = useRef(1);
  const onPage = useCallback((next: number) => void (page.current = next), []);
  const limit = aiLimit(document);
  const waiting = scan.waiting.has(document.id);
  /** Until it has figures, a file that AI can read offers a scan before the form. */
  const canScan = !records.length && !document.nothingFound && limit === null;
  const nothingFound = document.nothingFound === true && !records.length;
  const canScanAgain =
    limit === null && (nothingFound || records.some((record) => record.origin !== "example"));
  return (
    <>
      <section
        className="inspector-viewer"
        aria-label={`Document ${document.name}`}
        data-scanning={waiting || undefined}
      >
        {content.isError ? (
          <Problem error={content.error} retry={() => void content.refetch()} />
        ) : content.data ? (
          <DocumentPreview
            document={document}
            bytes={content.data}
            reading={current}
            onPage={onPage}
          />
        ) : (
          <DocumentSkeleton />
        )}
      </section>
      <section className="inspector-card inspector-pad inspector-reading">
        {waiting || (canScan && chosenId === undefined) ? (
          <ScanPanel document={document} scan={scan} onManual={() => setCurrentId(null)} />
        ) : (
          <>
            {nothingFound && (
              <div className="inspector-nothing">
                <h2>No figures in this file</h2>
                <p>
                  AI read it and found nothing for this checklist. If it is not evidence, delete it
                  from the list of documents. If a figure was missed, add it below.
                </p>
              </div>
            )}
            <div className="inspector-reading-head">
              <h2>
                {!current
                  ? "Add a figure"
                  : records.length > 1
                    ? `${records.length} figures in this file`
                    : "Read from this file"}
              </h2>
              {canScanAgain && <ScanAgain document={document} records={records} scan={scan} />}
            </div>
            {!current && (
              <p className="inspector-muted">
                {limit && !records.length && `${limit} `}Copy the figure exactly as it is printed.
              </p>
            )}
            {records.length > 1 && (
              <FigureList
                checklist={checklistFor(detail.file)}
                records={records}
                currentId={currentId}
                onChoose={(id, edit) => {
                  setCurrentId(id);
                  setEditingId(edit ? id : null);
                }}
              />
            )}
            <ReadingForm
              key={current ? `${current.id}:${editing}` : `new-${added}`}
              editing={editing}
              onEdit={() => setEditingId(current?.id ?? null)}
              onCancel={() => setEditingId(null)}
              document={document}
              record={current}
              detail={detail}
              placeOnPage={() => (document.type === "pdf" ? `Page ${page.current}` : "")}
              onBack={records.length > 0 || canScan ? () => setCurrentId(previousId) : null}
              onAdd={() => {
                setPreviousId(current?.id);
                setCurrentId(null);
                setAdded(added + 1);
              }}
              onSaved={async (id) => {
                await refresh();
                setCurrentId(id);
                setEditingId(null);
              }}
              onDeleted={async () => {
                await refresh();
                setCurrentId(records.find((record) => record.id !== current?.id)?.id ?? null);
              }}
            />
          </>
        )}
      </section>
    </>
  );
}

/** Every figure read from the open document; the chosen one is in the form below. */
function FigureList({
  checklist,
  records,
  currentId,
  onChoose,
}: {
  checklist: readonly ChecklistItem[];
  records: InspectorRecord[];
  currentId: string | null;
  onChoose: (id: string, edit: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  // Moves only this list, never the page.
  useEffect(() => {
    const row = box.current?.querySelector("[aria-current]")?.getBoundingClientRect();
    if (!box.current || !row) return;
    const view = box.current.getBoundingClientRect();
    if (row.top < view.top || row.bottom > view.bottom)
      box.current.scrollBy({ top: row.top - view.top - view.height / 2 });
  }, [currentId]);

  return (
    <div ref={box} className="inspector-figure-list" role="group" aria-label="Figures in this file">
      {checklist.map((item) => {
        const own = records
          .filter((record) => record.inputKey === item.key)
          .sort((a, b) => a.periodStart.localeCompare(b.periodStart));
        if (!own.length) return null;
        return (
          <div key={item.key}>
            <strong>{item.label}</strong>
            {own.map((record) => (
              <div key={record.id} aria-current={record.id === currentId || undefined}>
                <button type="button" onClick={() => onChoose(record.id, false)}>
                  <span>{formatMonths(record.periodStart, record.periodEnd)}</span>
                  <b>
                    {plain(record.amount)} {record.unit}
                  </b>
                </button>
                <button
                  type="button"
                  className="edit"
                  title="Edit"
                  aria-label={`Edit ${item.label}, ${formatMonths(record.periodStart, record.periodEnd)}`}
                  onClick={() => onChoose(record.id, true)}
                >
                  <Pencil size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

const plain = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 6 });

function ReadingForm({
  document,
  record,
  detail,
  placeOnPage,
  editing,
  onEdit,
  onCancel,
  onBack,
  onAdd,
  onSaved,
  onDeleted,
}: {
  document: InspectorDocument;
  record: InspectorRecord | null;
  detail: InspectorFileDetail;
  /** Where a newly typed figure is printed. */
  placeOnPage: () => string;
  editing: boolean;
  onEdit: () => void;
  /** Leaves the figure as it was. */
  onCancel: () => void;
  /** Leaves a new figure for the ones already in the file. */
  onBack: (() => void) | null;
  onAdd: () => void;
  onSaved: (id: string) => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const checklist = checklistFor(detail.file);
  const form = useDraft(`${document.id}:${record?.id ?? "new"}`, () => ({
    inputKey: record?.inputKey ?? "",
    amount: record ? plain(record.amount) : "",
    unit: record?.unit ?? "",
    periodStart: record?.periodStart ?? "",
    periodEnd: record?.periodEnd ?? "",
    hauled: record?.hauled ? plain(record.hauled) : "",
  }));
  const { inputKey, amount, unit, periodStart, periodEnd, hauled } = form.value;
  const [invalid, setInvalid] = useState("");
  const [removing, setRemoving] = useState(false);
  const item = checklist.find((entry) => entry.key === inputKey);

  const save = useMutation({
    mutationFn: async () => {
      const parsed = recordInputSchema.safeParse({
        inputKey,
        amount: parseNumber(amount),
        unit,
        periodStart,
        periodEnd,
        location: record?.location ?? placeOnPage(),
        hauled: item?.weight ? parseNumber(hauled) : null,
      });
      if (!parsed.success)
        throw new Error(
          parsed.error.issues[0]!.path[0] === "amount"
            ? "Enter the amount as a number."
            : parsed.error.issues[0]!.path[0] === "hauled"
              ? "Enter the amount hauled as a number."
              : parsed.error.issues[0]!.message,
        );
      const id = await saveRecord(detail.file.id, document.id, record?.id ?? null, parsed.data);
      form.clear();
      await onSaved(id);
    },
  });
  const remove = useMutation({
    mutationFn: async () => {
      await removeRecord(detail.file.id, record!.id);
      form.clear();
      await onDeleted();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setInvalid("");
    if (!item) return setInvalid("Choose which input this supports.");
    save.mutate();
  }

  return (
    <form className="inspector-fields single" onSubmit={submit}>
      <fieldset disabled={!editing}>
        <label>
          Supports input
          <select
            required
            value={inputKey}
            onChange={(event) => {
              const next = checklist.find((entry) => entry.key === event.target.value);
              form.set({
                inputKey: event.target.value,
                ...(next && !unitsFor(next.kind).includes(unit)
                  ? { unit: unitsFor(next.kind)[0]! }
                  : {}),
              });
            }}
          >
            <option value="" disabled>
              Choose an input
            </option>
            {checklist.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>
        <div className="inspector-pair amount">
          <label>
            Amount
            <input
              required
              autoFocus={record !== null && editing}
              inputMode="decimal"
              value={amount}
              onChange={(event) => form.set({ amount: event.target.value })}
            />
          </label>
          <label>
            Unit
            <select
              value={unit}
              disabled={!item}
              onChange={(event) => form.set({ unit: event.target.value })}
            >
              {(item ? unitsFor(item.kind) : [""]).map((entry) => (
                <option key={entry}>{entry}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="inspector-pair">
          <label>
            From
            <input
              type="date"
              required
              value={periodStart}
              onChange={(event) => form.set({ periodStart: event.target.value })}
            />
          </label>
          <label>
            To
            <input
              type="date"
              required
              value={periodEnd}
              onChange={(event) => form.set({ periodEnd: event.target.value })}
            />
          </label>
        </div>
        {item?.weight && (
          <label>
            Amount hauled ({item.weight.unit})
            <input
              inputMode="decimal"
              value={hauled}
              placeholder="Needed when distances differ"
              onChange={(event) => form.set({ hauled: event.target.value })}
            />
          </label>
        )}
      </fieldset>
      {invalid && <Problem error={new Error(invalid)} />}
      {save.isError && <Problem error={save.error} />}
      {remove.isError && <Problem error={remove.error} />}
      {form.unsaved && <p className="inspector-muted">Not saved yet.</p>}
      {removing ? (
        <div className="inspector-figure-actions">
          <span>Remove this figure?</span>
          <button
            type="button"
            className="inspector-button"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Remove
          </button>
          <button
            type="button"
            className="inspector-button secondary"
            onClick={() => setRemoving(false)}
          >
            Keep
          </button>
        </div>
      ) : (
        <div className="inspector-figure-actions">
          {editing ? (
            <>
              <button className="inspector-button" disabled={save.isPending}>
                {save.isPending ? "Saving…" : record ? "Save" : "Add figure"}
              </button>
              {(record || onBack) && (
                <button
                  type="button"
                  className="inspector-button secondary"
                  disabled={save.isPending}
                  onClick={() => {
                    if (!record) return onBack?.();
                    form.clear();
                    onCancel();
                  }}
                >
                  {record ? "Cancel" : "Back"}
                </button>
              )}
            </>
          ) : (
            <>
              <button
                key="edit"
                type="button"
                className="inspector-button"
                aria-label="Edit this figure"
                onClick={onEdit}
              >
                <Pencil size={15} aria-hidden="true" /> Edit
              </button>
              <button
                type="button"
                className="inspector-button secondary"
                aria-label="Remove this figure"
                onClick={() => setRemoving(true)}
              >
                Remove
              </button>
              <button
                type="button"
                className="inspector-button secondary"
                aria-label="Add another figure"
                onClick={onAdd}
              >
                Add new
              </button>
            </>
          )}
        </div>
      )}
    </form>
  );
}
