import { Link } from "@tanstack/react-router";
import { RotateCw, ScanLine } from "lucide-react";
import { useState } from "react";
import { usePremium } from "@/features/premium/hooks/usePremium";
import type { InspectorDocument, InspectorRecord } from "../contracts";

/** What the evidence screen is scanning, and how a document asks for its own scan. */
export interface Scan {
  /** Files AI can read that have no figures yet. */
  unread: InspectorDocument[];
  /** Files being read or waiting their turn. */
  waiting: ReadonlySet<string>;
  done: number;
  total: number;
  /** Something else is running, such as an upload. */
  busy: boolean;
  /** The member ticked that this file's documents may go to an outside AI service. */
  agreed: boolean;
  /** The tick was saved with an earlier scan, so it is not asked again. */
  agreedBefore: boolean;
  agree: (agreed: boolean) => void;
  start: (documents: InspectorDocument[]) => void;
}

/** Asked once for each verification file, before its first scan. */
function Consent({ scan }: { scan: Scan }) {
  if (scan.agreedBefore) return null;
  return (
    <label className="inspector-consent">
      <input
        type="checkbox"
        checked={scan.agreed}
        onChange={(event) => scan.agree(event.target.checked)}
      />
      <span>
        I may share these documents with an outside AI service, which reads the figures. Global
        Bioenergy Watch does not store them.
      </span>
    </label>
  );
}

/** Reads a file again, after asking when that would replace someone's work. */
export function ScanAgain({
  document,
  records,
  scan,
}: {
  document: InspectorDocument;
  records: InspectorRecord[];
  scan: Scan;
}) {
  const access = usePremium();
  const [asking, setAsking] = useState(false);
  if (!access.premium) return null;
  const read = records.filter((record) => record.origin === "ai");
  const edited = read.filter((record) => record.edited).length;
  const added = records.length - read.length;
  const start = () => {
    setAsking(false);
    scan.start([document]);
  };
  const label = read.length || document.nothingFound ? "Scan again" : "Scan with AI";
  if (!asking)
    return (
      <button
        type="button"
        className="inspector-button secondary inspector-again"
        disabled={scan.busy}
        onClick={() => (edited || added || !scan.agreedBefore ? setAsking(true) : start())}
      >
        <RotateCw size={15} aria-hidden="true" /> {label}
      </button>
    );
  return (
    <div className="inspector-again-ask" role="group" aria-label={label}>
      {edited > 0 && (
        <p>
          {edited === 1 ? "1 figure you edited" : `${edited} figures you edited`} will be replaced
          by what AI reads.
        </p>
      )}
      {added > 0 && (
        <p>
          {added === 1 ? "1 figure you entered stays" : `${added} figures you entered stay`}. Remove{" "}
          {added === 1 ? "it" : "them"} afterwards if AI finds the same.
        </p>
      )}
      <Consent scan={scan} />
      <div>
        <button
          type="button"
          className="inspector-button"
          disabled={scan.busy || !scan.agreed}
          onClick={start}
        >
          {label}
        </button>
        <button
          type="button"
          className="inspector-button secondary"
          onClick={() => setAsking(false)}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Takes the place of the figure form until a file has been scanned. */
export function ScanPanel({
  document,
  scan,
  onManual,
}: {
  document: InspectorDocument;
  scan: Scan;
  onManual: () => void;
}) {
  const access = usePremium();
  if (scan.waiting.has(document.id))
    return (
      <div className="inspector-scanning" role="status">
        <h2>Scanning this file…</h2>
        <p className="inspector-muted">
          Looking for amounts, units and dates
          {scan.total > 1 && `. ${scan.done} of ${scan.total} files done`}
        </p>
        <div className="inspector-skeleton" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>
    );
  return (
    <div className="inspector-scan">
      <span className="inspector-scan-icon" aria-hidden="true">
        <ScanLine size={26} />
      </span>
      {access.loading ? null : access.premium ? (
        <>
          <Consent scan={scan} />
          <button
            type="button"
            className={`inspector-button ${scan.unread.length > 1 ? "secondary" : ""}`}
            disabled={scan.busy || !scan.agreed}
            onClick={() => scan.start([document])}
          >
            Scan with AI
          </button>
          {scan.unread.length > 1 && (
            <button
              type="button"
              className="inspector-button"
              disabled={scan.busy || !scan.agreed}
              onClick={() =>
                scan.start([document, ...scan.unread.filter((each) => each.id !== document.id)])
              }
            >
              Scan all {scan.unread.length} files
            </button>
          )}
        </>
      ) : (
        <Link to={access.signedIn ? "/pricing" : "/auth"} className="inspector-button">
          {access.signedIn ? "Get Pro to scan with AI" : "Sign in to scan with AI"}
        </Link>
      )}
      <button type="button" className="inspector-link" onClick={onManual}>
        Enter manually
      </button>
    </div>
  );
}
