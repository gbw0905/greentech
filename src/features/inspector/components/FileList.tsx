import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Search, Trash2, X } from "lucide-react";
import { useState } from "react";
import { pathwayLabel } from "../checklist";
import { formatPeriod } from "../format";
import { PROGRAMS } from "../programs";
import { deleteFile, listFiles } from "../store";
import { CivantaBack } from "./CivantaBack";
import { Problem } from "./InspectorShell";
import { NewFileDialog } from "./NewFileDialog";
import { ListSkeleton } from "./Skeleton";

type FileSummary = Awaited<ReturnType<typeof listFiles>>[number];

export function FileList() {
  const files = useQuery({ queryKey: ["inspector-files"], queryFn: listFiles, retry: false });
  /** Undefined while the search box is closed. */
  const [search, setSearch] = useState<string>();
  const words = (search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const shown = files.data?.filter((file) => {
    const text =
      `${file.plantName} ${pathwayLabel(file.pathwayId)} ${PROGRAMS[file.program].label}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  return (
    <main className="inspector flex-1">
      <div className="inspector-hero">
        <CivantaBack />
        <div className="inspector-hero-inner">
          <div className="inspector-intro">
            <p className="inspector-wordmark">
              CIVanta <span>Inspector</span>
              <i aria-hidden="true">.</i>
            </p>
            <h1>Verification files</h1>
            <p>
              Collect the evidence behind every CI input, check it, and hand your verifier one clear
              Excel file.
            </p>
          </div>
          <section className="inspector-list" aria-labelledby="inspector-files-title">
            <div className="inspector-list-head">
              <h2 id="inspector-files-title">Verification files</h2>
              {files.data && <span className="inspector-count">{files.data.length}</span>}
              {!!files.data?.length && (
                <button
                  type="button"
                  className="inspector-search-toggle"
                  aria-label={search === undefined ? "Search files" : "Close search"}
                  aria-expanded={search !== undefined}
                  onClick={() => setSearch(search === undefined ? "" : undefined)}
                >
                  {search === undefined ? (
                    <Search size={19} aria-hidden="true" />
                  ) : (
                    <X size={19} aria-hidden="true" />
                  )}
                </button>
              )}
              <NewFileDialog />
            </div>
            {search !== undefined && !!files.data?.length && (
              <input
                type="search"
                className="inspector-search"
                aria-label="Search files"
                placeholder="Search by plant, fuel or program"
                autoFocus
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setSearch(undefined);
                }}
              />
            )}
            {files.isPending ? (
              <ListSkeleton />
            ) : files.isError ? (
              <Problem error={files.error} retry={() => void files.refetch()} />
            ) : shown?.length ? (
              <ul>
                {shown.map((file) => (
                  <FileRow key={file.id} file={file} />
                ))}
              </ul>
            ) : files.data.length ? (
              <p role="status" className="inspector-muted">
                No files match your search.
              </p>
            ) : (
              <div className="inspector-empty">
                <strong>No verification files yet</strong>
                <p>Start one for each plant and reporting period.</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function FileRow({ file }: { file: FileSummary }) {
  const tone = !file.hasRecords ? "" : file.open ? "warn" : "ok";
  const status = !file.hasRecords
    ? "No evidence yet"
    : file.open
      ? `${file.open} open ${file.open === 1 ? "issue" : "issues"}`
      : file.example
        ? "Example complete"
        : "Ready for verifier";
  const share = (count: number) => `${(count / file.total) * 100}%`;
  const resolved = file.total - file.open;
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: async () => {
      await deleteFile(file.id);
      await queryClient.invalidateQueries({ queryKey: ["inspector-files"] });
    },
  });
  return (
    <li>
      <div className="inspector-row-head">
        <Link
          to="/civanta/inspector/$fileId"
          params={{ fileId: file.id }}
          search={{ step: file.hasRecords ? "check" : "evidence" }}
        >
          {file.plantName}
        </Link>
        <span className={`inspector-status ${tone}`}>{status}</span>
        <button
          type="button"
          className="inspector-row-delete"
          aria-label={`Delete ${file.plantName}`}
          title="Delete"
          onClick={() => setAsking(true)}
        >
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>
      <small>
        {pathwayLabel(file.pathwayId)}
        <br />
        {PROGRAMS[file.program].label} · {formatPeriod(file.periodStart, file.periodEnd)}
      </small>
      {file.hasRecords && (
        <div className="inspector-row-progress">
          <div className="inspector-bar" aria-hidden="true">
            <i style={{ width: share(resolved) }} />
            <i
              className="warn"
              style={{ width: share(Math.max(0, file.withEvidence - resolved)) }}
            />
          </div>
          <small>
            {file.withEvidence} of {file.total} inputs have evidence
          </small>
        </div>
      )}
      {asking && (
        <div className="inspector-row-ask" role="alert">
          <span>
            Delete this file
            {file.documents > 0 &&
              ` and its ${file.documents} ${file.documents === 1 ? "document" : "documents"}`}
            ? This cannot be undone.
          </span>
          <button
            type="button"
            className="inspector-button secondary"
            onClick={() => setAsking(false)}
          >
            Keep
          </button>
          <button
            type="button"
            className="inspector-button danger"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Delete
          </button>
        </div>
      )}
      {remove.isError && <Problem error={remove.error} />}
    </li>
  );
}
