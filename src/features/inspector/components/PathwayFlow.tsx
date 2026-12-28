import { Route } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { pathwayById, PATHWAYS, type Pathway } from "../pathways";

/*
 * The flowchart of the CIVanta calculator, `public/civanta-workspace/pathway-picker.js`:
 * the same levels, lines, motion and review box.
 */

const TITLES = ["Fuel options", "Feedstock options", "Technology options"];

interface Option {
  id: string;
  label: string;
  routes?: number;
  /** Set on a technology, which completes a pathway. */
  pathway?: Pathway;
}

function optionsAt(depth: number, chosen: string[]): Option[] {
  const [fuel, feedstock] = chosen;
  if (depth === 0)
    return [...new Set(PATHWAYS.map(({ group }) => group))].map((group) => ({
      id: group,
      label: group,
      routes: PATHWAYS.filter((pathway) => pathway.group === group).length,
    }));
  const ofFuel = PATHWAYS.filter(({ group }) => group === fuel);
  if (depth === 1)
    return [...new Set(ofFuel.map((pathway) => pathway.feedstock))]
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ id: name, label: name }));
  return ofFuel
    .filter((pathway) => pathway.feedstock === feedstock)
    .map((pathway) => ({ id: pathway.technology, label: pathway.technology, pathway }));
}

const stepsOf = ({ group, feedstock, technology }: Pathway) => [group, feedstock, technology];
const isStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Draws a line from the open option of each level to every option of the next one. */
function drawConnectors(branch: HTMLElement) {
  if (!branch.offsetWidth) return;
  const svg = branch.querySelector("svg.inspector-flow-lines")!;
  const root = branch.querySelector<HTMLElement>(".inspector-flow-root")!;
  const lanes = [...branch.querySelectorAll<HTMLElement>(".inspector-flow-lane")];
  const stacked = matchMedia("(max-width: 730px)").matches;
  root.style.marginTop =
    !stacked && lanes[0] ? `${Math.max(0, (lanes[0].offsetHeight - root.offsetHeight) / 2)}px` : "";
  let count = 0;
  const line = (d: string, depth: number, kind: "spine" | "active" | "") => {
    let path = svg.children[count++];
    if (!path) {
      path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("pathLength", "1");
      svg.append(path);
    }
    path.setAttribute("d", d);
    path.setAttribute("data-depth", String(depth));
    path.setAttribute("data-kind", kind);
  };
  const canvas = branch.getBoundingClientRect();
  lanes.forEach((lane, depth) => {
    const from =
      depth === 0 ? root : lanes[depth - 1]!.querySelector<HTMLElement>('[data-selected="true"]');
    const targets = [...lane.querySelectorAll("button")];
    if (!from || !targets[0]) return;
    const source = from.getBoundingClientRect();
    const sourceX = (stacked ? source.left : source.right) - canvas.left;
    const sourceY = source.top + source.height / 2 - canvas.top;
    const targetX = targets[0].closest("li")!.getBoundingClientRect().left - canvas.left;
    const spineX = stacked ? 6 + depth * 7 : (sourceX + targetX) / 2;
    const curves = targets.map((button) => {
      const box = button.closest("li")!.getBoundingClientRect();
      const y = box.top + box.height / 2 - canvas.top;
      const bend = y - Math.sign(y - sourceY) * Math.min(9, Math.abs(y - sourceY));
      return { y, bend, active: button.dataset["selected"] === "true" };
    });
    const bends = curves.map(({ bend }) => bend);
    line(
      `M ${sourceX} ${sourceY} H ${spineX} M ${spineX} ${Math.min(sourceY, ...bends)} V ${Math.max(sourceY, ...bends)}`,
      depth,
      "spine",
    );
    const control = spineX + Math.min(9, targetX - spineX);
    for (const { y, bend, active } of curves)
      line(
        `M ${spineX} ${bend} Q ${spineX} ${y} ${control} ${y} H ${targetX}`,
        depth,
        active ? "active" : "",
      );
  });
  while (svg.children.length > count) svg.lastElementChild!.remove();
}

/** The lines of a level draw themselves while its options slide in. */
function animateLevel(branch: HTMLElement, depth: number) {
  if (isStill()) return;
  branch.querySelectorAll(`path[data-depth="${depth}"]`).forEach((path, index) => {
    path.getAnimations().forEach((animation) => animation.cancel());
    path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
      duration: 260,
      delay: Math.min(index, 6) * 12,
      easing: "ease-out",
      fill: "backwards",
    });
  });
  branch.querySelectorAll(`[data-level="${depth}"] button`).forEach((button, index) => {
    button.animate(
      [
        { opacity: 0, transform: "translateX(-12px)" },
        { opacity: 1, transform: "translateX(0)" },
      ],
      { duration: 260, delay: Math.min(index, 6) * 14, easing: "ease-out", fill: "backwards" },
    );
  });
}

/** Scrolls only when the element is outside the part of the page a member can see. */
function reveal(element: HTMLElement, focus: boolean) {
  if (focus) element.focus({ preventScroll: true });
  const box = element.getBoundingClientRect();
  const covered = document.querySelector(".site-chrome")?.getBoundingClientRect().bottom ?? 0;
  if (box.top < covered || box.bottom > window.innerHeight)
    window.scrollBy({ top: box.top - covered - 18, behavior: "instant" });
}

interface View {
  /** The pathway this view started from; another one replaces the view. */
  from: string | null;
  chosen: string[];
  /** How many levels are open. */
  open: number;
  /** The first level that has just appeared. */
  entered: number;
}

const viewOf = (pathwayId: string | null): View => {
  const pathway = pathwayId === null ? undefined : pathwayById(pathwayId);
  return pathway
    ? { from: pathwayId, chosen: stepsOf(pathway), open: 3, entered: 3 }
    : { from: pathwayId, chosen: [], open: 1, entered: 1 };
};

export function PathwayFlow({
  pathwayId,
  onBrowse,
  onConfirm,
}: {
  /** Null until a pathway has been chosen. */
  pathwayId: string | null;
  /** Another branch was opened, so the chart no longer shows the chosen pathway. */
  onBrowse: () => void;
  onConfirm: (pathwayId: string) => void;
}) {
  const [view, setView] = useState(() => viewOf(pathwayId));
  if (view.from !== pathwayId) setView(viewOf(pathwayId));
  const [review, setReview] = useState<Pathway>();
  const branch = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  /** The levels fading out, which a newer click cancels. */
  const leaving = useRef<Animation[]>([]);
  /** Where focus and the page go once the new level is on screen. */
  const next = useRef<{ depth: number; keyboard: boolean } | null>(null);
  const { chosen, open, entered } = view;

  const stopLeaving = () => {
    leaving.current.forEach((animation) => animation.cancel());
    leaving.current = [];
  };

  useLayoutEffect(() => {
    const element = branch.current!;
    stopLeaving();
    drawConnectors(element);
    for (let depth = view.entered; depth < view.open; depth++) animateLevel(element, depth);
    if (next.current) {
      const { depth, keyboard } = next.current;
      const heading = element.querySelector<HTMLElement>(`[data-level="${depth}"] h3`);
      if (heading) reveal(heading, keyboard);
      next.current = null;
    }
    const observer = new ResizeObserver(() => drawConnectors(element));
    observer.observe(element);
    for (const lane of element.querySelectorAll(".inspector-flow-lane")) observer.observe(lane);
    return () => observer.disconnect();
  }, [view]);

  // The chart draws itself the first time it scrolls into view.
  useEffect(() => {
    const element = branch.current!;
    const first = element.querySelector('[data-level="0"] button');
    if (!first || isStill()) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry || entry.intersectionRatio < 0.35) return;
        observer.disconnect();
        const levels = element.querySelectorAll(".inspector-flow-lane").length;
        for (let depth = 0; depth < levels; depth++) animateLevel(element, depth);
      },
      { threshold: 0.35 },
    );
    observer.observe(first);
    return () => {
      observer.disconnect();
      stopLeaving();
    };
  }, []);

  /** Fades every level from `depth` on, then shows the next view. */
  function leave(depth: number, change: Omit<View, "from">) {
    stopLeaving();
    const finish = () => setView({ from: pathwayId, ...change });
    const gone = [...branch.current!.querySelectorAll<HTMLElement>("[data-level], [data-depth]")]
      .filter((each) => Number(each.dataset["level"] ?? each.dataset["depth"]) >= depth)
      .map((each) =>
        each.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 115, fill: "forwards" }),
      );
    if (!gone.length || isStill()) {
      gone.forEach((animation) => animation.cancel());
      return finish();
    }
    leaving.current = gone;
    Promise.all(gone.map(({ finished }) => finished)).then(
      () => {
        if (leaving.current === gone) finish();
      },
      () => {}, // A newer click cancelled it.
    );
  }

  function choose(option: Option, depth: number, event: MouseEvent) {
    if (option.pathway) {
      stopLeaving();
      setReview(option.pathway);
      dialog.current!.showModal();
      return;
    }
    const same = chosen[depth] === option.id;
    if (same && open > depth + 1) return leave(depth + 1, { chosen, open: depth + 1, entered: 3 });
    next.current = { depth: depth + 1, keyboard: event.detail === 0 };
    if (!same) onBrowse();
    leave(depth + 1, {
      chosen: same ? chosen : [...chosen.slice(0, depth), option.id],
      open: depth + 2,
      entered: depth + 1,
    });
  }

  return (
    <>
      <div className="inspector-flow" ref={branch}>
        <svg className="inspector-flow-lines" aria-hidden="true" focusable="false" />
        <button
          type="button"
          className="inspector-flow-root"
          aria-expanded={open > 0}
          onClick={(event) => {
            if (open) return leave(0, { chosen, open: 0, entered: 3 });
            next.current = { depth: 0, keyboard: event.detail === 0 };
            leave(0, { chosen, open: 1, entered: 0 });
          }}
        >
          <span className="inspector-flow-icon" aria-hidden="true">
            <Route size={16} />
          </span>
          <strong>Choose a fuel</strong>
          <span className="inspector-flow-sign" aria-hidden="true">
            {open ? "−" : "+"}
          </span>
        </button>
        {TITLES.slice(0, open).map((title, depth) => (
          <div
            key={`${depth} ${chosen.slice(0, depth).join(" / ")}`}
            className="inspector-flow-lane"
            data-level={depth}
            role="group"
            aria-label={title}
          >
            <h3 tabIndex={-1}>{title}</h3>
            <ul>
              {optionsAt(depth, chosen).map((option) => {
                const isChosen = chosen[depth] === option.id;
                const isOpen = !option.pathway && isChosen && open > depth + 1;
                const selected = isOpen || (!!option.pathway && isChosen);
                return (
                  <li key={option.id}>
                    <button
                      type="button"
                      data-selected={selected}
                      aria-expanded={option.pathway ? undefined : isOpen}
                      aria-haspopup={option.pathway ? "dialog" : undefined}
                      aria-current={option.pathway && isChosen ? "true" : undefined}
                      onClick={(event) => choose(option, depth, event)}
                    >
                      <span className="inspector-flow-copy">
                        <strong>{option.label}</strong>
                        {option.routes !== undefined && (
                          <small>
                            {option.routes} {option.routes === 1 ? "route" : "routes"}
                          </small>
                        )}
                      </span>
                      {selected && (
                        <span className="inspector-flow-tick" aria-hidden="true">
                          ✓
                        </span>
                      )}
                      <span className="inspector-flow-sign" aria-hidden="true">
                        {option.pathway ? "↗" : isOpen ? "−" : "+"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="inspector-flow-review"
        aria-labelledby="inspector-flow-review-title"
      >
        <h2 id="inspector-flow-review-title">Review pathway</h2>
        {review && (
          <ol>
            {["Fuel", "Feedstock", "Technology"].map((label, index) => (
              <li key={label}>
                <small>{label}</small>
                <strong>{stepsOf(review)[index]}</strong>
              </li>
            ))}
          </ol>
        )}
        <div className="inspector-dialog-actions">
          <button
            type="button"
            className="inspector-button secondary"
            onClick={() => dialog.current!.close()}
          >
            Back
          </button>
          <button
            type="button"
            className="inspector-button"
            onClick={() => {
              dialog.current!.close();
              if (!review) return;
              setView(viewOf(review.id));
              onConfirm(review.id);
            }}
          >
            Confirm pathway <span aria-hidden="true">→</span>
          </button>
        </div>
      </dialog>
    </>
  );
}
