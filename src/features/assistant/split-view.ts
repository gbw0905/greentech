/**
 * Puts the assistant beside the page instead of over it. Pages choose their layout with media
 * queries, which only know the window's width, so each width in them is moved by the space the
 * assistant takes. The page then lays itself out as it would in a window that much narrower.
 */
const originals = new WeakMap<CSSMediaRule, string>();

/** "(max-width: 900px)" moved by 400 is "(max-width: 1300px)". Heights stay as they are. */
export function shiftWidths(media: string, by: number) {
  return media.replace(/\([^()]*\bwidth\b[^()]*\)/g, (condition) =>
    condition.replace(
      /(\d*\.?\d+)(px|rem|em)\b/g,
      (_match, size: string, unit: string) => `${Number(size) * (unit === "px" ? 1 : 16) + by}px`,
    ),
  );
}

function shiftRules(rules: CSSRuleList, by: number) {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule) {
      const original = originals.get(rule) ?? rule.media.mediaText;
      if (/\bwidth\b/.test(original) && !rule.cssText.includes(".chat-dock")) {
        originals.set(rule, original);
        const next = by ? shiftWidths(original, by) : original;
        if (rule.media.mediaText !== next) rule.media.mediaText = next;
      }
    }
    const inner = (rule as CSSGroupingRule).cssRules as CSSRuleList | undefined;
    if (inner?.length) shiftRules(inner, by);
  }
}

function shiftPage(by: number) {
  for (const sheet of document.styleSheets) {
    try {
      shiftRules(sheet.cssRules, by);
    } catch {
      // Another site's stylesheet (fonts) cannot be read, and has no layout in it.
    }
  }
}

/** Keeps the page beside an assistant of this width until the returned function is called. */
export function splitPage(width: number) {
  const root = document.documentElement;
  root.dataset["chatSplit"] = "";
  shiftPage(width);
  // Another page can bring its own stylesheet.
  const update = () => shiftPage(width);
  const observer = new MutationObserver((changes) => {
    for (const { addedNodes } of changes)
      for (const node of addedNodes)
        if (node instanceof HTMLLinkElement) node.addEventListener("load", update, { once: true });
    update();
  });
  observer.observe(document.head, { childList: true });
  return () => {
    observer.disconnect();
    delete root.dataset["chatSplit"];
    shiftPage(0);
  };
}
