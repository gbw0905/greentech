import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useAuthSession } from "@/features/auth/hooks/useAuthSession";
import { capture } from "@/features/analytics/client";
import { CivantaBack } from "@/features/inspector/components/CivantaBack";
import { FillDialog, type FillRequest } from "@/features/civanta/fill/FillDialog";
import type { FilledValues } from "@/features/civanta/fill/FillReview";

export const Route = createFileRoute("/civanta_/calculator")({
  head: () => ({
    links: [{ rel: "stylesheet", href: "/civanta-workspace/assets/civanta-actions.css?v=12" }],
    meta: [
      { title: "CIVanta Calculator | Global Bioenergy Watch" },
      {
        name: "description",
        content:
          "Build and save plant pathways, compare CI scenarios and estimate credit potential.",
      },
    ],
  }),
  component: CivantaPage,
});

const workspaceUrl = "/civanta-workspace/index.html";

type WorkspaceState = "loading" | "error" | "portfolio" | "plant";

function CivantaPage() {
  const { user, loading: authLoading } = useAuthSession();
  const frame = useRef<HTMLIFrameElement>(null);
  const quickActionsHost = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(720);
  const [demoOpen, setDemoOpen] = useState(false);
  const [fill, setFill] = useState<FillRequest | null>(null);
  const demoDialog = useRef<HTMLDialogElement>(null);
  const [workspaceState, setWorkspaceState] = useState<WorkspaceState>("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const ready = workspaceState === "portfolio" || workspaceState === "plant";
  const loadStartedAt = useRef(performance.now());
  const loadReported = useRef(-1);
  useEffect(() => {
    if (loadReported.current === loadAttempt || workspaceState === "loading") return;
    loadReported.current = loadAttempt;
    capture(ready ? "civanta_workspace_loaded" : "civanta_workspace_load_failed", {
      feature: "civanta",
      load_ms: Math.round(performance.now() - loadStartedAt.current),
      initial_view: ready ? workspaceState : null,
      attempt: loadAttempt + 1,
      signed_in: !!user,
    });
  }, [workspaceState, ready, loadAttempt, user]);
  useEffect(() => {
    if (!authLoading && ready) {
      frame.current?.contentWindow?.postMessage(
        { type: "civanta-auth-changed" },
        window.location.origin,
      );
    }
  }, [user?.id, authLoading, ready]);
  useEffect(() => {
    const workspace = frame.current;
    const host = quickActionsHost.current;
    if (!workspace || !host) return;
    host.dataset["ready"] = "true";

    function measure() {
      const body = workspace?.contentDocument?.body;
      if (body) {
        const minimum = body.classList.contains("plant-list-open") ? 0 : 500;
        setHeight(Math.max(minimum, Math.ceil(body.offsetHeight)));
      }
    }

    const observer = new ResizeObserver(measure);
    const syncPortfolio = () => {
      const body = workspace.contentDocument?.body;
      if (body?.hasAttribute("data-workspace-ready")) {
        setWorkspaceState(body.classList.contains("plant-list-open") ? "portfolio" : "plant");
      }
    };
    const portfolioObserver = new MutationObserver(syncPortfolio);

    function observeWorkspace() {
      observer.disconnect();
      portfolioObserver.disconnect();
      const document = workspace?.contentDocument;
      if (document?.URL === "about:blank") return;
      const body = document?.body;
      if (!body?.hasAttribute("data-workspace-ready")) {
        if (!document || document.readyState === "complete") setWorkspaceState("error");
        return;
      }
      const portfolioCopy = document.querySelector(".portfolio-copy");
      if (portfolioCopy && !document.getElementById("civantaWatchDemo")) {
        const button = document.createElement("button");
        button.id = "civantaWatchDemo";
        button.type = "button";
        button.textContent = "▶  Watch demo";
        button.setAttribute("aria-haspopup", "dialog");
        button.style.cssText = "display:inline-flex;align-items:center;justify-content:center;margin-top:20px;padding:11px 22px;min-height:44px;border:1px solid #a5d8c8;border-radius:8px;color:#fff;background:rgba(255,255,255,.10);font:inherit;font-size:15px;font-weight:600;cursor:pointer;white-space:nowrap;";
        button.addEventListener("mouseenter", () => { button.style.background = "rgba(255,255,255,.22)"; });
        button.addEventListener("mouseleave", () => { button.style.background = "rgba(255,255,255,.10)"; });
        button.addEventListener("click", () => setDemoOpen(true));
        portfolioCopy.append(button);
      }
      measure();
      syncPortfolio();
      observer.observe(body);
      portfolioObserver.observe(body, {
        attributes: true,
        attributeFilter: ["class", "data-workspace-ready"],
      });
      workspace?.contentWindow?.postMessage(
        { type: "civanta-mount-actions" },
        window.location.origin,
      );
    }

    function receiveWorkspaceMessage(event: MessageEvent) {
      if (
        event.origin !== window.location.origin ||
        event.source !== frame.current?.contentWindow
      ) {
        return;
      }

      if (event.data?.type === "civanta-workspace-ready") {
        observeWorkspace();
      } else if (
        event.data?.type === "civanta-analytics" &&
        typeof event.data.event === "string" &&
        event.data.event.startsWith("civanta_")
      ) {
        capture(event.data.event, { ...event.data.properties, feature: "civanta" });
      } else if (event.data?.type === "civanta-fill-open") {
        setFill(event.data as FillRequest);
      } else if (event.data?.type === "civanta-scroll") {
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        workspace?.scrollIntoView({
          block: "start",
          behavior: reducedMotion ? "instant" : "smooth",
        });
      }
    }

    workspace.addEventListener("load", observeWorkspace);
    window.addEventListener("message", receiveWorkspaceMessage);
    observeWorkspace();
    return () => {
      observer.disconnect();
      portfolioObserver.disconnect();
      workspace.contentDocument?.getElementById("civantaWatchDemo")?.remove();
      workspace.removeEventListener("load", observeWorkspace);
      window.removeEventListener("message", receiveWorkspaceMessage);
    };
  }, [loadAttempt]);

  useEffect(() => {
    const dialog = demoDialog.current;
    if (workspaceState !== "portfolio") {
      setDemoOpen(false);
      return;
    }
    if (demoOpen && dialog && !dialog.open) dialog.showModal();
    if (!demoOpen && dialog?.open) dialog.close();
  }, [demoOpen, workspaceState]);

  /** Hands the checked values to the workspace, which answers whether its form took them. */
  function applyValues(request: FillRequest, filled: FilledValues) {
    return new Promise<boolean>((resolve) => {
      const finish = (ok: boolean) => {
        clearTimeout(timer);
        window.removeEventListener("message", answer);
        resolve(ok);
      };
      const answer = (event: MessageEvent) => {
        if (
          event.origin === window.location.origin &&
          event.source === frame.current?.contentWindow &&
          event.data?.type === "civanta-fill-done" &&
          event.data.id === request.id
        )
          finish(event.data.ok === true);
      };
      const timer = setTimeout(() => finish(false), 3000);
      window.addEventListener("message", answer);
      frame.current?.contentWindow?.postMessage(
        { type: "civanta-fill-use", id: request.id, ...filled },
        window.location.origin,
      );
    });
  }

  function retry() {
    loadStartedAt.current = performance.now();
    setWorkspaceState("loading");
    setLoadAttempt((attempt) => attempt + 1);
  }

  return (
    <main
      className="civanta-host flex-1 bg-background"
      data-portfolio={workspaceState === "portfolio" ? "" : undefined}
      data-workspace-ready={ready ? "" : undefined}
    >
      {/* An open plant has its own way back to the list of plants. */}
      {workspaceState !== "plant" && <CivantaBack />}
      <div ref={quickActionsHost} data-civanta-actions-host />
      {workspaceState === "portfolio" && (
      <dialog ref={demoDialog} aria-labelledby="civanta-video-title" onClose={() => setDemoOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setDemoOpen(false); }} className="m-auto w-[calc(100%-2rem)] max-w-5xl rounded-xl border bg-background p-4 text-foreground shadow-xl backdrop:bg-black/70 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="civanta-video-title" className="text-lg font-semibold">CIvanta product demonstration</h2>
          <button type="button" autoFocus aria-label="Close video" className="rounded-md border px-3 py-1 text-xl" onClick={() => setDemoOpen(false)}>×</button>
        </div>
        {demoOpen && <iframe className="aspect-video w-full rounded-lg border-0" src="https://www.youtube-nocookie.com/embed/3kcQ6U87vSQ" title="CIvanta product demonstration" referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />}
        <a href="https://www.youtube.com/watch?v=3kcQ6U87vSQ" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm underline">Watch on YouTube</a>
      </dialog>
      )}
      {/* The files stay while the same plant is open, and are gone after that. */}
      {fill && (
        <FillDialog key={`${fill.plantId} ${fill.pathwayId}`} request={fill} onUse={applyValues} />
      )}
      {!ready && (
        <div className="civanta-workspace-status">
          {workspaceState === "error" ? (
            <>
              <p role="alert">The workspace couldn’t load.</p>
              <button type="button" onClick={retry}>
                Try again
              </button>
            </>
          ) : (
            <>
              <span className="civanta-workspace-spinner" aria-hidden="true" />
              <p role="status">Loading workspace…</p>
            </>
          )}
        </div>
      )}
      <iframe
        key={loadAttempt}
        ref={frame}
        src={workspaceUrl}
        title="CIVanta fuel pathway workspace"
        referrerPolicy="same-origin"
        className="mx-auto block w-[min(var(--site-content-width),calc(100%_-_2_*_var(--site-gutter)))] border-0 [scroll-margin-top:var(--site-chrome-height)]"
        style={{ height }}
      />
    </main>
  );
}
