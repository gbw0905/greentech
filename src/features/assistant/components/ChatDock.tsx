import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Columns2, GripVertical, Sparkles, SquarePen, X } from "lucide-react";
import { splitPage } from "../split-view";
import "./ChatDock.css";

const AssistantChat = lazy(() =>
  import("./AssistantChat").then((module) => ({ default: module.AssistantChat })),
);

const NO_MESSAGES: never[] = [];
const LAYOUT_KEY = "civanta-assistant-layout";
const MIN_WIDTH = 380;
const START_WIDTH = 440;
/** What stays for the page: enough for its phone layout. */
const MIN_PAGE = 460;
const MIN_SPLIT_WINDOW = 900;

function savedLayout() {
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "{}") as Record<string, unknown>;
    return {
      split: saved["split"] === true,
      width: Number(saved["width"]) || START_WIDTH,
    };
  } catch {
    return { split: false, width: START_WIDTH };
  }
}

/** CIVanta Assistant on every page: a button in the corner that opens a panel on the right. */
export function ChatDock() {
  const [open, setOpen] = useState(false);
  /** Counts conversations; 0 until the first opening, so pages do not load the chat for nothing. */
  const [conversation, setConversation] = useState(0);
  const [layout, setLayout] = useState({ split: false, width: START_WIDTH });
  const [windowWidth, setWindowWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  const canSplit = windowWidth >= MIN_SPLIT_WINDOW;
  const split = layout.split && canSplit;
  const maxWidth = Math.max(MIN_WIDTH, windowWidth - MIN_PAGE);
  const width = Math.min(Math.max(layout.width, MIN_WIDTH), maxWidth);

  useEffect(() => {
    setLayout(savedLayout());
    const measure = () => setWindowWidth(document.documentElement.clientWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    if (open) panel.current?.querySelector("textarea")?.focus();
  }, [open]);

  useEffect(() => {
    document.documentElement.style.setProperty("--chat-dock-width", `${width}px`);
  }, [width]);

  // While the bar is dragged the page only narrows; it takes its new layout when let go.
  const settledWidth = useRef(width);
  if (!dragging) settledWidth.current = width;
  const pageShift = settledWidth.current;
  useEffect(() => {
    if (open && split) return splitPage(pageShift);
    return undefined;
  }, [open, split, pageShift]);

  function change(next: Partial<typeof layout>) {
    const changed = { ...layout, width, ...next };
    setLayout(changed);
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(changed));
    } catch {
      // Storage is blocked: the layout just is not remembered.
    }
  }

  function close() {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus());
  }

  return (
    <div className="chat-dock">
      <button
        ref={launcher}
        type="button"
        className="chat-dock-launcher"
        aria-label="Open CIVanta Assistant"
        aria-expanded={open}
        aria-controls="chat-dock-panel"
        hidden={open}
        onClick={() => {
          setConversation((count) => count || 1);
          setOpen(true);
        }}
      >
        <Sparkles size={20} aria-hidden="true" />
        <span>Ask CIVanta</span>
      </button>
      <aside
        ref={panel}
        id="chat-dock-panel"
        className="chat-dock-panel"
        aria-label="CIVanta Assistant"
        data-open={open || undefined}
        data-split={split || undefined}
        data-dragging={dragging || undefined}
        inert={!open}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
        }}
      >
        {/* The bar between the page and the assistant. */}
        <div
          className="chat-dock-resize"
          role="separator"
          aria-orientation="vertical"
          aria-label="Assistant width"
          aria-valuenow={Math.round(width)}
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={Math.round(maxWidth)}
          tabIndex={0}
          title="Drag to resize"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
          }}
          onPointerMove={(event) => {
            if (dragging) change({ width: windowWidth - event.clientX - (split ? 0 : 12) });
          }}
          onLostPointerCapture={() => setDragging(false)}
          onDoubleClick={() => change({ width: START_WIDTH })}
          onKeyDown={(event) => {
            const step = { ArrowLeft: 24, ArrowRight: -24 }[event.key];
            if (!step) return;
            event.preventDefault();
            change({ width: Math.min(Math.max(width + step, MIN_WIDTH), maxWidth) });
          }}
        >
          <GripVertical size={14} aria-hidden="true" />
        </div>
        <header>
          <span className="chat-dock-mark" aria-hidden="true">
            <Sparkles size={18} />
          </span>
          <h2>CIVanta Assistant</h2>
          <button
            type="button"
            aria-label="New chat"
            title="New chat"
            onClick={() => setConversation((count) => count + 1)}
          >
            <SquarePen size={18} aria-hidden="true" />
          </button>
          {canSplit && (
            <button
              type="button"
              aria-label="Split screen"
              aria-pressed={split}
              title={split ? "Show over the page" : "Show beside the page"}
              onClick={() => change({ split: !split })}
            >
              <Columns2 size={18} aria-hidden="true" />
            </button>
          )}
          <button type="button" aria-label="Close CIVanta Assistant" title="Close" onClick={close}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        {conversation > 0 && (
          <Suspense fallback={<p className="chat-dock-loading">Opening the assistant…</p>}>
            <AssistantChat
              key={conversation}
              threadId={null}
              initialMessages={NO_MESSAGES}
              compact
            />
          </Suspense>
        )}
      </aside>
    </div>
  );
}
