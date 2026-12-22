import { useMutation } from "@tanstack/react-query";
import type { InputCheck } from "../check";
import { hasExamples, type InspectorFileDetail } from "../contracts";
import { statusLabel, statusTone } from "../format";
import { programOf } from "../programs";
import { startPack } from "../store";
import { Problem } from "./InspectorShell";

export function PackStep({
  detail,
  checks,
  onBack,
}: {
  detail: InspectorFileDetail;
  checks: InputCheck[];
  onBack: (inputKey?: string) => void;
}) {
  const open = checks.filter((check) => !check.resolved);
  const count = detail.documents.length;
  const example = hasExamples(detail);
  const program = programOf(detail.file.program);
  const unused = detail.documents.filter(
    (document) => !detail.records.some((record) => record.documentId === document.id),
  );
  const contents = [
    ["Summary", "Plant, period and reported CI, with the result and explanation for each input"],
    ["Figures", "Every figure with its dates, document, page and printed line"],
    ["Documents", "Every file you used, with a fingerprint that shows if it was changed later"],
    ["Change history", "What was added, changed or removed, and when"],
  ];
  const download = useMutation({
    mutationFn: async () => {
      const events = await startPack(detail.file.id);
      const { buildPack } = await import("../pack");
      const pack = await buildPack(detail, checks, events);
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(pack.bytes)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = pack.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return pack.name;
    },
  });
  return (
    <div className="inspector-pack">
      <section className="inspector-card inspector-pad">
        <h2>What is in the Excel file</h2>
        <dl className="inspector-contents">
          {contents.map(([title, body]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{body}</dd>
            </div>
          ))}
        </dl>
        {program.alsoNeeds.length > 0 && (
          <>
            <h2>Also needed for {program.label.replace("Federal ", "")}</h2>
            <p className="inspector-muted">
              Inspector does not check these. Collect them yourself.
            </p>
            <ul className="inspector-also">
              {program.alsoNeeds.map((need) => (
                <li key={need}>{need}</li>
              ))}
            </ul>
          </>
        )}
        {count > 0 && (
          <p className="inspector-muted">
            The Excel file lists your documents but does not contain them. Your verifier may ask for
            the originals, so keep them.
          </p>
        )}
      </section>
      <div className="inspector-side">
        <section className="inspector-card inspector-pad">
          <h2>
            {open.length === 0
              ? count
                ? "No open issues"
                : "No documents yet"
              : open.length === 1
                ? "1 issue is still open"
                : `${open.length} issues are still open`}
          </h2>
          {example && (
            <p className="inspector-note">
              This file holds fictional example documents, so its Excel file is marked EXAMPLE. Do
              not send it to a verifier.
            </p>
          )}
          {open.length > 0 && (
            <>
              <p className="inspector-note">
                You can download a draft now. Resolve or explain these before you send the final
                file.
              </p>
              <ul className="inspector-issues">
                {open.map((check) => (
                  <li key={check.key}>
                    <button
                      type="button"
                      className="inspector-link"
                      onClick={() => onBack(check.key)}
                    >
                      {check.label}
                    </button>
                    <span className={`inspector-status ${statusTone(check)}`}>
                      {statusLabel(check)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {unused.length > 0 && (
            <p className="inspector-note">
              No figures come from {unused.map((document) => document.name).join(", ")}. Delete{" "}
              {unused.length === 1 ? "it" : "them"} in Evidence if your verifier does not need{" "}
              {unused.length === 1 ? "it" : "them"}.
            </p>
          )}
          <div className="inspector-stack">
            <button
              type="button"
              className="inspector-button"
              disabled={download.isPending}
              onClick={() => download.mutate()}
            >
              {download.isPending
                ? "Preparing…"
                : example
                  ? "Download example Excel"
                  : open.length || !count
                    ? "Download draft Excel"
                    : "Download Excel"}
            </button>
            <button type="button" className="inspector-button secondary" onClick={() => onBack()}>
              Back to Check
            </button>
          </div>
          {download.isSuccess && (
            <p className="inspector-muted" role="status">
              Downloaded {download.data}
            </p>
          )}
          {download.isError && <Problem error={download.error} />}
        </section>
        <p className="inspector-muted">
          CIVanta Inspector prepares the evidence. An accredited verifier gives the final decision.
        </p>
      </div>
    </div>
  );
}
