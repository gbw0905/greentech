/**
 * Verification files, kept in this browser with IndexedDB. Documents leave it only
 * when the member asks AI to read them (read-with-ai.ts).
 * Every screen goes through these functions, so a server can replace this file
 * without changing the screens.
 */
import { canExplain, checkFile, findingFingerprint, summarize } from "./check";
import { checklistFor, convert, keepsMeaning } from "./checklist";
import {
  documentType,
  hasExamples,
  MAX_DOCUMENT_BYTES,
  type DocumentType,
  type FileInput,
  type InspectorDocument,
  type InspectorEvent,
  type InspectorFileDetail,
  type InspectorRecord,
  type RecordInput,
} from "./contracts";
import { sha256 } from "./pack";
import type { Reading } from "./readings";

interface StoredFile extends InspectorFileDetail {
  id: string;
  events: InspectorEvent[];
}

/** One year of records from a fictional corn ethanol plant, in `public/inspector-examples`. */
const EXAMPLES = {
  pathwayId: "ethanol-corn",
  period: { start: "2025-01-01", end: "2025-12-31" },
  names: [
    "production-report-2025.xlsx",
    "corn-scale-house-export-2025.csv",
    "gas-statement-2025-h1.pdf",
    "gas-statement-2025-h2.pdf",
    "power-statement-2025-h1.pdf",
    "power-statement-2025-h2.pdf",
    "power-bill-2025-06-scan.jpg",
    "denaturant-statement-2025.pdf",
    "ddgs-settlement-2025.pdf",
    "rail-freight-statement-2025.pdf",
  ],
};

let opening: Promise<IDBDatabase> | undefined;
function database() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("civanta-inspector", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("files", { keyPath: "id" });
      request.result.createObjectStore("contents");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = undefined;
      reject(new Error("This browser is blocking storage, so files cannot be saved."));
    };
  });
  return opening;
}

/** Files saved before other programs were added name the program's calculator differently. */
function current(entry: StoredFile): StoredFile {
  if ((entry.file.ciSource as string) === "lcfs_calculator") entry.file.ciSource = "program";
  return entry;
}

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Reads, changes and saves one file in a single transaction; an error saves nothing. */
async function change(
  fileId: string,
  action: string,
  work: (file: StoredFile, contents: IDBObjectStore) => unknown,
) {
  const transaction = (await database()).transaction(["files", "contents"], "readwrite");
  const saved = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        transaction.error?.name === "QuotaExceededError"
          ? new Error("This browser has no space left for more documents.")
          : (transaction.error ?? new Error("The change could not be saved.")),
      );
  });
  saved.catch(() => {}); // Reported below; this only stops a duplicate console error.
  const files = transaction.objectStore("files");
  const stored = (await result(files.get(fileId))) as StoredFile | undefined;
  try {
    if (!stored) throw new Error("This verification file was not found in this browser.");
    current(stored);
    const detail = work(stored, transaction.objectStore("contents"));
    stored.events.push({
      id: (stored.events.at(-1)?.id ?? 0) + 1,
      action,
      detail: JSON.stringify(detail ?? {}),
      at: new Date().toISOString(),
    });
    files.put(stored);
  } catch (error) {
    transaction.abort();
    throw error;
  }
  await saved;
}

async function stored(fileId: string) {
  const files = (await database()).transaction("files").objectStore("files");
  const file = (await result(files.get(fileId))) as StoredFile | undefined;
  if (!file) throw new Error("This verification file was not found in this browser.");
  return current(file);
}

const checksOf = ({ file, records }: InspectorFileDetail) =>
  checkFile(checklistFor(file), file, records);

export async function listFiles() {
  const files = (await database()).transaction("files").objectStore("files");
  const all = (await result(files.getAll())) as StoredFile[];
  return all
    .sort((a, b) => b.file.createdAt.localeCompare(a.file.createdAt))
    .map(current)
    .map((entry) => {
      const { total, withEvidence, open } = summarize(checksOf(entry));
      const { file, records, documents } = entry;
      return {
        ...file,
        total,
        withEvidence,
        open: open.length,
        hasRecords: records.length > 0,
        documents: documents.length,
        example: hasExamples(entry),
      };
    });
}

export async function getFile(fileId: string): Promise<InspectorFileDetail> {
  const { file, documents, records } = await stored(fileId);
  return { file, documents, records };
}

export async function createFile(input: FileInput) {
  const id = crypto.randomUUID();
  const at = new Date().toISOString();
  const entry: StoredFile = {
    id,
    file: { ...input, id, explanations: {}, createdAt: at },
    documents: [],
    records: [],
    events: [{ id: 1, action: "file_created", detail: JSON.stringify(input), at }],
  };
  const files = (await database()).transaction("files", "readwrite").objectStore("files");
  await result(files.add(entry));
  return { id };
}

/**
 * Saves the setup. Another pathway or program can ask for other inputs, so figures that no
 * longer mean the same are removed and files AI found nothing in may be scanned again.
 */
export const updateFile = (fileId: string, input: FileInput) =>
  change(fileId, "file_changed", (entry) => {
    // Once the member enters a setup of their own, there is nothing to put back.
    if (input.periodStart !== entry.file.periodStart || input.periodEnd !== entry.file.periodEnd)
      delete entry.file.periodBeforeExamples;
    if (
      input.pathwayId !== entry.file.pathwayId ||
      input.reportedCi !== null ||
      input.inputs.some(({ reported }) => reported !== null)
    )
      delete entry.file.setupBeforeExamples;
    const before = checklistFor(entry.file);
    const after = checklistFor(input);
    Object.assign(entry.file, input);
    if (before === after) return input;
    const keeps = (key: string) => keepsMeaning(key, before, after);
    const removed = entry.records.filter((record) => !keeps(record.inputKey));
    entry.records = entry.records.filter((record) => keeps(record.inputKey));
    entry.file.explanations = Object.fromEntries(
      Object.entries(entry.file.explanations).filter(([key]) => keeps(key)),
    );
    for (const document of entry.documents) delete document.nothingFound;
    return { ...input, removed };
  });

export const saveExplanation = (fileId: string, inputKey: string, text: string) =>
  change(fileId, "explanation_saved", (entry) => {
    const check = checksOf(entry).find((candidate) => candidate.key === inputKey);
    if (!text.trim()) throw new Error("Write an explanation for the verifier.");
    if (!check || !canExplain(check))
      throw new Error("This input has nothing to explain right now.");
    entry.file.explanations[inputKey] = {
      text: text.trim(),
      at: new Date().toISOString(),
      fingerprint: findingFingerprint(check),
    };
    return { inputKey, text };
  });

function matchesType(bytes: Uint8Array, type: DocumentType) {
  const starts = (...head: number[]) => head.every((byte, index) => bytes[index] === byte);
  switch (type) {
    case "pdf":
      return new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-");
    case "png":
      return starts(0x89, 0x50, 0x4e, 0x47);
    case "jpg":
      return starts(0xff, 0xd8, 0xff);
    case "heic":
      return new TextDecoder("latin1").decode(bytes.subarray(4, 8)) === "ftyp";
    case "xls":
      return starts(0xd0, 0xcf, 0x11, 0xe0);
    case "xlsx":
      return starts(0x50, 0x4b, 0x03, 0x04);
    case "csv":
      return !bytes.includes(0);
  }
}

async function readDocument(name: string, source: Blob) {
  const type = documentType(name);
  if (!type) throw new Error("Use a PDF, Excel, CSV, JPG, PNG or HEIC file.");
  if (source.size > MAX_DOCUMENT_BYTES) throw new Error("The file is larger than 4 MB.");
  const content = await source.arrayBuffer();
  const bytes = new Uint8Array(content);
  if (!bytes.length || !matchesType(bytes, type))
    throw new Error("The file could not be read. Check that it opens on your computer.");
  const document: InspectorDocument = {
    id: crypto.randomUUID(),
    name: name.slice(-200),
    type,
    size: bytes.length,
    sha256: await sha256(bytes),
    uploadedAt: new Date().toISOString(),
  };
  return { document, content };
}

export async function addDocument(fileId: string, source: File) {
  const { document, content } = await readDocument(source.name, source);
  await change(fileId, "document_added", (entry, contents) => {
    if (entry.documents.some((existing) => existing.sha256 === document.sha256))
      throw new Error("This exact file is already in this verification file.");
    entry.documents.push(document);
    contents.put(content, document.id);
    return document;
  });
  return document;
}

/**
 * Adds the fictional documents, not scanned yet, so the member sees AI read them.
 * Only to an empty file, so they never mix with a real plant's evidence, and the file takes the
 * examples' dates so that they fit.
 */
export async function addExamples(fileId: string) {
  const loaded = await Promise.all(
    EXAMPLES.names.map(async (name) => {
      const response = await fetch(`/inspector-examples/${name}`);
      if (!response.ok) throw new Error("The example files could not be loaded. Please try again.");
      return readDocument(name, await response.blob());
    }),
  );
  await change(fileId, "examples_added", (entry, contents) => {
    if (entry.documents.length)
      throw new Error("Example files can only be added to an empty verification file.");
    const { periodStart: start, periodEnd: end } = entry.file;
    const { period } = EXAMPLES;
    if (start !== period.start || end !== period.end) {
      entry.file.periodBeforeExamples = { start, end };
      entry.file.periodStart = period.start;
      entry.file.periodEnd = period.end;
    }
    if (entry.file.pathwayId !== EXAMPLES.pathwayId) {
      const { pathwayId, inputs, reportedCi, ciSource, explanations } = entry.file;
      entry.file.setupBeforeExamples = { pathwayId, inputs, reportedCi, ciSource, explanations };
      // Another pathway's reported figures and CI do not belong to a corn ethanol plant.
      Object.assign(entry.file, {
        pathwayId: EXAMPLES.pathwayId,
        inputs: [],
        reportedCi: null,
        ciSource: "program",
        explanations: {},
      });
    }
    for (const { document, content } of loaded) {
      entry.documents.push({ ...document, example: true });
      contents.put(content, document.id);
    }
    return loaded.map(({ document }) => document);
  });
}

/** Clears every document and figure, and puts the file's own dates back after the examples. */
export const removeAllDocuments = (fileId: string) =>
  change(fileId, "documents_removed", (entry, contents) => {
    const removed = entry.documents;
    for (const { id } of removed) contents.delete(id);
    entry.documents = [];
    entry.records = [];
    const before = entry.file.periodBeforeExamples;
    if (before) {
      entry.file.periodStart = before.start;
      entry.file.periodEnd = before.end;
      delete entry.file.periodBeforeExamples;
    }
    const setup = entry.file.setupBeforeExamples;
    if (setup) {
      Object.assign(entry.file, setup);
      delete entry.file.setupBeforeExamples;
    }
    return removed;
  });

/** Deletes a verification file with its documents. There is no way back. */
export async function deleteFile(fileId: string) {
  const { documents } = await stored(fileId);
  const transaction = (await database()).transaction(["files", "contents"], "readwrite");
  const done = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("The file could not be deleted."));
  });
  transaction.objectStore("files").delete(fileId);
  for (const document of documents) transaction.objectStore("contents").delete(document.id);
  await done;
}

export async function loadDocument(documentId: string): Promise<ArrayBuffer> {
  const contents = (await database()).transaction("contents").objectStore("contents");
  const content = (await result(contents.get(documentId))) as ArrayBuffer | undefined;
  if (!content) throw new Error("This document is no longer in this browser.");
  return content;
}

export const removeDocument = (fileId: string, documentId: string) =>
  change(fileId, "document_removed", (entry, contents) => {
    const removed = entry.documents.find((document) => document.id === documentId);
    entry.documents = entry.documents.filter((document) => document.id !== documentId);
    entry.records = entry.records.filter((record) => record.documentId !== documentId);
    contents.delete(documentId);
    return removed;
  });

/** Notes when the member agreed that this file's documents may go to AI. */
export const agreeToAi = (fileId: string) =>
  change(fileId, "ai_agreed", (entry) => {
    entry.file.aiConsentAt = new Date().toISOString();
  });

/**
 * Figures read by AI count at once; the member can edit any of them.
 * Reading a document again replaces what AI read before and keeps what the member added.
 */
export const addReadings = (fileId: string, documentId: string, readings: Reading[]) =>
  change(fileId, "figures_read_by_ai", (entry) => {
    const document = entry.documents.find((candidate) => candidate.id === documentId);
    if (!document) throw new Error("This document was removed.");
    const added = readings.map((reading) => ({
      ...reading,
      id: crypto.randomUUID(),
      documentId,
      origin: "ai" as const,
    }));
    const old = (record: InspectorRecord) =>
      record.documentId === documentId && record.origin === "ai";
    const replaced = entry.records.filter(old);
    if (replaced.length && !added.length)
      throw new Error("AI found no figures this time, so the earlier ones were kept.");
    document.nothingFound = !added.length;
    entry.records = [...entry.records.filter((record) => !old(record)), ...added];
    return replaced.length ? { replaced, added } : added;
  });

/** Saves a new or edited figure and returns its id. */
export async function saveRecord(
  fileId: string,
  documentId: string,
  recordId: string | null,
  input: RecordInput,
) {
  const id = recordId ?? crypto.randomUUID();
  await change(fileId, recordId ? "figure_confirmed" : "figure_added", (entry) => {
    const item = checklistFor(entry.file).find((each) => each.key === input.inputKey);
    if (!item) throw new Error("Choose which input this supports.");
    if (convert(input.amount, input.unit, input.unit, item.kind) === null)
      throw new Error(`Choose a unit that fits ${item.label.toLowerCase()}.`);
    if (item.combine === "average" && input.amount <= 0)
      throw new Error("Enter a number greater than 0.");
    if (!recordId) {
      const record: InspectorRecord = {
        ...input,
        id,
        documentId,
        sourceText: "",
        origin: "manual",
      };
      entry.records.push(record);
      return record;
    }
    const before = entry.records.find((record) => record.id === recordId);
    if (!before) throw new Error("This figure no longer exists.");
    const keys = Object.keys(input) as (keyof RecordInput)[];
    const changed = keys.some((key) => (before[key] ?? null) !== (input[key] ?? null));
    const after = { ...before, ...input, edited: before.edited || changed };
    entry.records = entry.records.map((record) => (record.id === recordId ? after : record));
    return { before, after };
  });
  return id;
}

export const removeRecord = (fileId: string, recordId: string) =>
  change(fileId, "figure_removed", (entry) => {
    const removed = entry.records.find((record) => record.id === recordId);
    entry.records = entry.records.filter((record) => record.id !== recordId);
    return removed;
  });

/** Records that the verifier's Excel file was made, then returns the history to put in it. */
export async function startPack(fileId: string) {
  await change(fileId, "pack_created", () => undefined);
  return (await stored(fileId)).events;
}
