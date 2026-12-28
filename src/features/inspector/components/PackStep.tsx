import { useMutation } from "@tanstack/react-query";
import { summarize, type InputCheck } from "../check";
import { hasExamples, type InspectorFileDetail } from "../contracts";
import { explainFinding } from "../format";
import { loadPackReference } from "../pack-reference";
import { programOf } from "../programs";
import { startPack } from "../store";
import { Problem } from "./InspectorShell";

export function PackStep({
  detail,
  checks,
}: {
  detail: InspectorFileDetail;
  checks: InputCheck[];
}) {
  const { open } = summarize(checks);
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
    ["Emission factors", "Reference values for this file's inputs, each with its source"],
    ["Global factor library", "CIVanta's full factor catalog with sources"],
    ["Keys and sources", "What the terms mean, how evidence is compared and data protection"],
  ];
  const download = useMutation({
    mutationFn: async () => {
      const [{ buildPack }, reference] = await Promise.all([
        import("../pack"),
        loadPackReference(),
      ]);
      // The history records a download only once everything it needs has loaded.
      const events = await startPack(detail.file.id);
      const pack = await buildPack(detail, checks, events, reference);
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
    },
  });
  return (
    <>
      <div className="inspector-topbar">
        <p>
          <strong>
            {open.length
              ? `Draft: ${open.length} open ${open.length === 1 ? "issue" : "issues"}`
              : "No open issues"}
          </strong>
        </p>
        <button
          type="button"
          className="inspector-button next"
          disabled={download.isPending}
          onClick={() => download.mutate()}
        >
          {download.isPending
            ? "Preparing…"
            : open.length
              ? "Download draft Excel"
              : "Download Excel"}
        </button>
      </div>
      {download.isError && <Problem error={download.error} />}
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
          <p className="inspector-muted">
            The Excel file lists your documents but does not contain them. Your verifier may ask for
            the originals, so keep them.
          </p>
        </section>
        <div className="inspector-side">
          {(open.length > 0 || example || unused.length > 0) && (
            <section aria-label="Before you download">
              {open.length > 0 && (
                <div className="inspector-note">
                  {open.map((check) => (
                    <p key={check.key}>
                      <strong>{check.label}:</strong> {explainFinding(check)}
                    </p>
                  ))}
                  <p>
                    The Excel file says so too. Explain or fix it in Check to remove the draft mark.
                  </p>
                </div>
              )}
              {example && (
                <p className="inspector-note">
                  This file holds example documents with made-up numbers, so do not send its Excel
                  file to a verifier.
                </p>
              )}
              {unused.length > 0 && (
                <p className="inspector-note">
                  No figures come from {unused.map((document) => document.name).join(", ")}. Delete{" "}
                  {unused.length === 1 ? "it" : "them"} in Evidence if your verifier does not need{" "}
                  {unused.length === 1 ? "it" : "them"}.
                </p>
              )}
            </section>
          )}
          <p className="inspector-muted">
            CIVanta Inspector prepares the evidence. An accredited verifier gives the final
            decision.
          </p>
        </div>
      </div>
    </>
  );
}
