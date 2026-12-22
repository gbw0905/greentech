import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useAuthSession } from "@/features/auth/hooks/useAuthSession";
import { capture } from "@/features/analytics/client";

export const Route = createFileRoute("/civanta")({
  head: () => ({
    links: [{ rel: "stylesheet", href: "/civanta-workspace/assets/civanta-actions.css?v=12" }],
    meta: [
      { title: "CIVanta | Global Bioenergy Watch" },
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
  const [introDismissed, setIntroDismissed] = useState(false);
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
      <div ref={quickActionsHost} data-civanta-actions-host />
      {workspaceState === "portfolio" && (
        <section
          aria-label="CIvanta product introduction"
          className="mx-auto my-4 w-[min(var(--site-content-width),calc(100%_-_2_*_var(--site-gutter)))] rounded-xl border bg-background p-4 sm:p-6"
        >
          {introDismissed ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button type="button" className="text-sm underline" onClick={() => setIntroDismissed(false)}>
                Show product introduction
              </button>
              <button type="button" className="rounded-lg border px-4 py-2 text-sm font-semibold text-[#176B4A]" onClick={() => setDemoOpen(true)}>
                Watch demo
              </button>
            </div>
          ) : (
            <div className="grid items-center gap-6 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#176B4A]">Global Bioenergy Watch</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#173e59] sm:text-4xl">CIvanta</h2>
                <p className="mt-2 text-lg font-medium text-[#173e59]">Carbon intelligence, simplified.</p>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
                  Calculate carbon intensity, analyze lifecycle emissions and optimize fuel pathways.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button type="button" className="rounded-lg bg-[#176B4A] px-4 py-2.5 text-sm font-semibold text-white" onClick={() => { setIntroDismissed(true); frame.current?.scrollIntoView({ block: "start" }); }}>
                    Launch workspace
                  </button>
                  <button type="button" className="rounded-lg border border-[#176B4A] px-4 py-2.5 text-sm font-semibold text-[#176B4A]" onClick={() => setDemoOpen(true)}>
                    Watch demo
                  </button>
                </div>
              </div>
              <button type="button" aria-label="Play CIvanta product demonstration" onClick={() => setDemoOpen(true)} className="group relative aspect-video w-full overflow-hidden rounded-lg bg-[#173e59] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                <img src="https://i.ytimg.com/vi/3kcQ6U87vSQ/hqdefault.jpg" alt="" loading="lazy" className="h-full w-full object-cover" />
                <span className="absolute inset-0 bg-black/20 group-hover:bg-black/30" />
                <span className="absolute left-1/2 top-1/2 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-xl text-[#176B4A]" aria-hidden="true">▶</span>
                <span className="absolute bottom-3 left-3 rounded bg-black/70 px-2 py-1 text-xs text-white">CIvanta product demonstration</span>
              </button>
            </div>
          )}
          <dialog ref={demoDialog} aria-labelledby="civanta-video-title" onClose={() => setDemoOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setDemoOpen(false); }} className="m-auto w-[calc(100%-2rem)] max-w-5xl rounded-xl border bg-background p-4 text-foreground shadow-xl backdrop:bg-black/70 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="civanta-video-title" className="text-lg font-semibold">CIvanta product demonstration</h2>
              <button type="button" autoFocus aria-label="Close video" className="rounded-md border px-3 py-1 text-xl" onClick={() => setDemoOpen(false)}>×</button>
            </div>
            {demoOpen && <iframe className="aspect-video w-full rounded-lg border-0" src="https://www.youtube-nocookie.com/embed/3kcQ6U87vSQ" title="CIvanta product demonstration" referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />}
            <a href="https://www.youtube.com/watch?v=3kcQ6U87vSQ" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm underline">Watch on YouTube</a>
          </dialog>
        </section>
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
