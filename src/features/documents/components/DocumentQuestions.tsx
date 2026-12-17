import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { DocumentQuestionTurn, EvidenceCitation } from "../contracts";

const noEvidence = "I couldn’t find a supporting passage for that question.";

export function DocumentQuestions({
  analysisId,
  onCitation,
}: {
  analysisId: string;
  onCitation: ((citation: EvidenceCitation) => void) | undefined;
}) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<DocumentQuestionTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function ask(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const history = turns.slice(-3).map((turn) => ({
        question: turn.question,
        answer:
          turn.points
            .map((point) => point.answer)
            .join(" ")
            .slice(0, 1600) || noEvidence,
      }));
      const response = await fetch("/api/document-question", {
        method: "POST",
        credentials: "same-origin",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysisId, question: text, history }),
      });
      if (!response.headers.get("Content-Type")?.includes("application/json"))
        throw new Error("Could not load the answer. Please try again.");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load the answer.");
      setTurns((previous) => [...previous, { question: text, points: result.points }]);
      setQuestion("");
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : "Please try again.");
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section
      className="space-y-3 rounded-md border border-border p-4"
      aria-labelledby="document-questions-heading"
    >
      <h3 id="document-questions-heading" className="font-display text-lg font-bold">
        Ask about this document
      </h3>
      <div aria-live="polite" aria-relevant="additions" className="space-y-4">
        {turns.map((turn, index) => (
          <article className="space-y-2 border-b border-border pb-3" key={index}>
            <h4 className="break-words text-sm font-semibold">{turn.question}</h4>
            {turn.points.length === 0 && (
              <p className="text-sm text-muted-foreground">{noEvidence}</p>
            )}
            {turn.points.map((point, n) => (
              <div className="space-y-1 text-sm" key={n}>
                <p>{point.answer}</p>
                <blockquote className="border-l-2 border-primary pl-3 text-muted-foreground">
                  <p>“{point.excerpt}”</p>
                  {onCitation ? (
                    <button
                      type="button"
                      className="text-primary underline"
                      onClick={() => onCitation(point)}
                    >
                      {point.source}
                    </button>
                  ) : (
                    <cite>{point.source}</cite>
                  )}
                </blockquote>
              </div>
            ))}
          </article>
        ))}
      </div>
      <form onSubmit={ask} className="space-y-2">
        <label htmlFor="document-follow-up" className="text-sm font-medium">
          Your follow-up question
        </label>
        <Textarea
          id="document-follow-up"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={busy}
          maxLength={1000}
          placeholder="Which parties must comply, and by when?"
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy || !question.trim()}>
          {busy ? "Checking the document…" : "Ask question"}
        </Button>
      </form>
    </section>
  );
}
