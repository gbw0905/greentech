import { proposeInput } from "./pdf-input-units.mjs";

const byId = (id) => document.getElementById(id);
const panel = byId("pdfInputs"),
  file = byId("pdfInputFile"),
  consent = byId("pdfConsent");
const read = byId("pdfRead"),
  apply = byId("pdfApply"),
  status = byId("pdfStatus");
const review = byId("pdfReview"),
  gaps = byId("pdfGaps"),
  sources = byId("pdfSources");
let request, draft, objectUrl;
const inventory = () => (sel.id === "rng-dairy" ? dairy : generic);
function node(tag, text) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
}
function fields() {
  if (sel.id === "rng-dairy")
    return DSEC.flatMap((s) =>
      s.fields.map(([key, label, unit]) =>
        key === "digester"
          ? {
              key,
              label,
              unit,
              options: [
                "",
                "Covered Lagoon",
                "Enclosed Vessel",
                "Complete Mix",
                "Plug Flow",
                "Fixed Film",
              ],
            }
          : { key, label, unit },
      ),
    );
  const result = [];
  for (const input of byId("genericFields").querySelectorAll(
    "input[type=number][data-key], select[data-key]",
  )) {
    const key = input.dataset.key;
    if (
      key.startsWith("alloc") ||
      (input.tagName === "SELECT" && !["powerSource", "gasSource", "exhaustVehicle"].includes(key))
    )
      continue;
    const label = input.closest("label");
    if (!label) continue;
    const field = {
      key,
      label: label.querySelector(".label")?.textContent || key,
      unit: label.querySelector("small")?.textContent || "",
    };
    if (input.options)
      field.options = Array.from(input.options, (o) => (o.value ? o.textContent : ""));
    result.push(field);
  }
  return result;
}
function showSaved() {
  sources.replaceChildren();
  const state = inventory();
  const records = Object.entries(state._pdfSources || {}).filter(
    ([k, r]) => r && r.value === state[k],
  );
  if (!records.length) return;
  const details = node("details");
  details.append(node("summary", "Imported source references (" + records.length + ")"));
  for (const [, r] of records)
    details.append(
      node(
        "p",
        r.label +
          " · " +
          r.value +
          " " +
          r.unit +
          " · " +
          r.file +
          ", p. " +
          r.page +
          " · " +
          r.quote +
          (r.outputMj ? " · Fuel output used: " + r.outputMj + " MJ" : ""),
      ),
    );
  sources.append(details);
}
function reset() {
  request?.abort();
  request = null;
  draft = null;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  file.value = "";
  consent.checked = false;
  read.disabled = true;
  apply.hidden = true;
  review.replaceChildren();
  gaps.replaceChildren();
  status.textContent = "";
}
function showGaps() {
  const state = inventory(),
    farm = sel.id === "rng-dairy";
  const path = CATALOG.find((p) => p.id === sel.id);
  const required = farm ? [...dairyNumericFields, "digester"] : requiredInventoryFields(path);
  const catalog = farm
    ? DSEC.flatMap((section) => section.fields)
    : [...gfields, ...gadvance, ...inventoryDetails, energyField];
  const labels = new Map(catalog.map(([key, label]) => [key, label]));
  const missing = required.filter((k) => state[k] == null || state[k] === "");
  if (!farm) {
    for (const [key, value] of requiredAllocationEntries()) {
      if (value === true || Number.isFinite(value) || (typeof value === "string" && value.trim()))
        continue;
      const control = document.querySelector('[data-key="' + key + '"]');
      const label = control?.closest("label")?.querySelector(".label")?.textContent;
      missing.push(
        label ||
          (key === "allocationShared"
            ? "Shared stages for co-product allocation"
            : "Co-product allocation details"),
      );
    }
  }
  gaps.textContent = missing.length
    ? "Required inventory still missing: " +
      [...new Set(missing.map((k) => labels.get(k) || k))].join(", ") +
      "."
    : "";
  const questions = farm
    ? [
        ["months", "Which months do the production and utility records cover?"],
        [
          "injected",
          "How much biomethane was injected in that period, in MMBtu on a higher heating value basis?",
        ],
        ["electricity", "How many kWh did digestion and upgrading consume during those months?"],
      ]
    : [
        [
          "volume",
          "What annual fuel production does the plant report in " +
            productionBasis(path).unit +
            "?",
        ],
        [
          "kwh",
          "How many kWh did the plant use, and how many MJ of fuel did it produce over the same period?",
        ],
        ["ng", "How much natural gas did the plant consume per MJ of fuel output?"],
      ];
  const pending = questions.filter(([key]) => missing.includes(key));
  if (pending.length) {
    const list = node("ul");
    for (const [, question] of pending) list.append(node("li", question));
    gaps.append(node("h4", "Questions for the plant team"), list);
  }
}
function syncRead() {
  read.disabled = !!request || !file.files.length || !consent.checked;
}
file.addEventListener("change", () => {
  const selected = file.files[0];
  request?.abort();
  request = null;
  draft = null;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  review.replaceChildren();
  gaps.replaceChildren();
  status.textContent = "";
  apply.hidden = true;
  consent.checked = false;
  if (selected && (selected.size > 4 * 1024 * 1024 || !/\.pdf$/i.test(selected.name))) {
    file.value = "";
    status.textContent = "Choose a PDF up to 4 MB.";
  }
  syncRead();
});
consent.addEventListener("change", syncRead);
panel.addEventListener("toggle", () => {
  if (panel.open) showSaved();
});
window.addEventListener("civanta-stage-changed", () => {
  reset();
  panel.open = false;
  showSaved();
});
for (const id of ["backToPlants", "genericExample", "resetInventory"])
  byId(id)?.addEventListener("click", () => {
    reset();
    showSaved();
  });
function addRow(row, field) {
  const card = node("div");
  card.className = "panel-soft";
  const tick = node("input");
  tick.type = "checkbox";
  const label = node("label");
  label.append(tick, document.createTextNode(" " + field.label));
  const existing = inventory()[field.key];
  const existingLabel =
    field.options && typeof existing === "number" ? field.options[existing] : existing;
  const amount = node(
    "p",
    row.value +
      " " +
      row.unit +
      (row.period ? " · " + row.period : "") +
      " · Current: " +
      (existingLabel ?? "blank"),
  );
  const evidence = node("p", "“" + row.quote + "”");
  const link = node("a", "Open source PDF · page " + row.page);
  link.href = objectUrl + "#page=" + row.page;
  link.target = "_blank";
  link.rel = "noopener";
  const verification = node(
    "p",
    row.evidence === "matched"
      ? "Passage matched to page text."
      : "Compare this reading with the original page before selecting it.",
  );
  const preview = node("p");
  card.append(label, amount, evidence, link, verification, preview);
  let output;
  const proposed = () => proposeInput(field, row, output?.valueAsNumber);
  if (proposed().needsOutput) {
    const basis = node("label", "Fuel output for the same facility and reporting period (MJ) ");
    output = node("input");
    output.type = "number";
    output.min = "0";
    output.step = "any";
    basis.append(output);
    card.append(basis);
  }
  function refresh() {
    const p = proposed();
    tick.checked = false;
    tick.disabled = p.value === undefined;
    preview.textContent =
      p.reason || "Calculator entry: " + (field.options ? row.value : p.value + " " + field.unit);
  }
  output?.addEventListener("input", refresh);
  refresh();
  review.append(card);
  return { row, field, tick, proposed, existing, denominator: () => output?.valueAsNumber };
}
read.addEventListener("click", async () => {
  const pdf = file.files[0];
  if (!pdf || !consent.checked || request) return;
  const owner = inventory(),
    pathway = sel.id,
    spec = fields(),
    controller = new AbortController();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  draft = null;
  request = controller;
  syncRead();
  apply.hidden = true;
  review.replaceChildren();
  gaps.replaceChildren();
  status.textContent = "Reading the PDF and matching values to this pathway…";
  try {
    const form = new FormData();
    form.set("file", pdf);
    form.set("consent", "yes");
    form.set(
      "spec",
      JSON.stringify({ pathway: CATALOG.find((p) => p.id === pathway).name, fields: spec }),
    );
    const response = await fetch("/api/civanta-pdf-inputs", {
      method: "POST",
      credentials: "same-origin",
      signal: controller.signal,
      body: form,
    });
    if (!response.headers.get("content-type")?.includes("application/json"))
      throw Error("Could not read this PDF. Try a smaller extract.");
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "PDF reading failed.");
    if (owner !== inventory() || pathway !== sel.id || stage !== 1 || controller.signal.aborted)
      return;
    objectUrl = URL.createObjectURL(pdf);
    const rows = data.candidates.flatMap((row) => {
      const field = spec.find((f) => f.key === row.key);
      return field ? [addRow(row, field)] : [];
    });
    draft = { owner, pathway, rows, name: pdf.name };
    status.textContent = rows.length
      ? "Review the source and select the values to apply. Choose one reading per field."
      : "No matching inputs were found. Try another source or use manual entry.";
    apply.hidden = !rows.length;
    showGaps();
  } catch (error) {
    if (!controller.signal.aborted) status.textContent = error.message || "Could not read PDF.";
  } finally {
    if (request === controller) {
      request = null;
      syncRead();
    }
  }
});
apply.addEventListener("click", () => {
  if (!draft || draft.owner !== inventory() || draft.pathway !== sel.id || stage !== 1) {
    reset();
    return;
  }
  const chosen = draft.rows.filter((r) => r.tick.checked);
  if (!chosen.length) {
    status.textContent = "Select at least one reviewed value.";
    return;
  }
  const keys = new Set(),
    current = new Map(fields().map((f) => [f.key, f]));
  for (const r of chosen) {
    if (keys.has(r.field.key)) {
      status.textContent = "Choose only one reading for " + r.field.label + ".";
      return;
    }
    keys.add(r.field.key);
    if (
      draft.owner[r.field.key] !== r.existing ||
      current.get(r.field.key)?.unit !== r.field.unit ||
      r.proposed().value === undefined
    ) {
      status.textContent = "The inventory or unit changed. Read the PDF again before applying.";
      return;
    }
  }
  const state = inventory();
  state._pdfSources ||= {};
  for (const r of chosen) {
    const value = r.proposed().value;
    state[r.field.key] = value;
    state._pdfSources[r.field.key] = {
      value,
      label: r.field.label,
      unit: r.field.unit,
      file: draft.name,
      page: r.row.page,
      quote: r.row.quote,
      period: r.row.period,
      reportedValue: r.row.value,
      reportedUnit: r.row.unit,
      evidence: r.row.evidence,
      outputMj: r.denominator() || null,
    };
  }
  markDirty();
  renderInputs();
  reset();
  showSaved();
  showGaps();
  status.textContent =
    chosen.length +
    " input" +
    (chosen.length === 1 ? "" : "s") +
    " applied. Review the remaining fields before running CI.";
});
