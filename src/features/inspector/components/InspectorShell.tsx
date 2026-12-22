import type { ReactNode } from "react";
import "../inspector.css";

export function InspectorShell({ children }: { children: ReactNode }) {
  return (
    <main className="inspector flex-1">
      <div className="inspector-page">{children}</div>
    </main>
  );
}

export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="inspector-problem" role="alert">
      <span>{error instanceof Error ? error.message : "Something went wrong."}</span>
      {retry && (
        <button type="button" className="inspector-button secondary" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
