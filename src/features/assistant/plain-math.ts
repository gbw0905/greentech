const SYMBOLS: Record<string, string> = {
  approx: "≈",
  cdot: "×",
  ge: "≥",
  geq: "≥",
  le: "≤",
  leq: "≤",
  pm: "±",
  rightarrow: "→",
  sim: "~",
  times: "×",
  to: "→",
};

/** The chat does not typeset formulas, so "$\text{CO}_2$" is shown as "CO₂". Prices stay as they are. */
export function plainMath(text: string) {
  return text.replace(/\$\$?([^$\n]*[\\_^][^$\n]*)\$\$?/g, (_, formula: string) =>
    formula
      .replace(/\\(?:text|mathrm|mathbf|mathit)\s*\{([^{}]*)\}/g, "$1")
      .replace(/_\{?(\d+)\}?/g, (_match, digits: string) =>
        [...digits].map((digit) => "₀₁₂₃₄₅₆₇₈₉"[Number(digit)]).join(""),
      )
      .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1) / ($2)")
      .replace(/\\([%,;! ])/g, (_match, sign: string) => (sign === "%" ? "%" : " "))
      .replace(/\\([a-zA-Z]+)/g, (_match, name: string) => SYMBOLS[name] ?? name)
      .replace(/ {2,}/g, " ")
      .trim(),
  );
}
