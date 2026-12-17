// Interpret only explicit, compatible units. The review can display unsupported units without writing them.
function compact(unit) {
  return unit
    .normalize("NFKC")
    .toLowerCase()
    .replace(/co₂/g, "co2")
    .replace(/\s+/g, "")
    .replace(/peryear|\/yr$/g, "/year")
    .replace(/usgallons?/g, "usgal")
    .replace(/standardcubicfeet/g, "scf");
}

function escapePattern(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function quotedMeasurement(row) {
  const number = escapePattern(row.value.trim());
  const unit = row.unit.normalize("NFKC").trim().split(/\s+/u).map(escapePattern).join("\\s*");
  if (!unit) return false;
  const pattern = new RegExp(
    "(?<![\\d,.+−-])" + number + "\\s*" + unit + "(?![\\p{L}\\p{N}²³]|\\s*(?:/|per\\b))",
    "iu",
  );
  return pattern.test(row.quote.normalize("NFKC"));
}

export function proposeInput(field, row, outputMj) {
  if (row.evidence === "unmatched")
    return { reason: "The quoted passage could not be verified on this page. Check it manually." };
  if (row.issue.trim()) return { reason: row.issue };
  if (!row.quote.toLowerCase().includes(row.value.trim().toLowerCase()))
    return { reason: "Check the value against the source page." };
  if (field.options) {
    const match = field.options.findIndex(
      (o) => o && o.toLowerCase() === row.value.trim().toLowerCase(),
    );
    if (match < 0) return { reason: "Choose the appropriate option in the form." };
    return { value: field.key === "digester" ? field.options[match] : match };
  }
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(row.value.trim()))
    return { reason: "Confirm the numeric format in the form." };
  const raw = Number(row.value.replace(/,/g, ""));
  const unit = compact(row.unit);
  const target = compact(
    field.unit
      .split("·")[0]
      .replace(/ over reporting period/i, "")
      .trim(),
  );
  if (!unit || !quotedMeasurement(row))
    return { reason: "Verify the unit and its basis on the source page." };
  let value;
  const aliases = {
    averagehead: ["head"],
    "months(1–12)": ["months", "month"],
    "fraction0–1": ["fraction"],
    miles: ["mi", "mile"],
    scf: ["scf"],
    "kgvs/head/day": ["kgvs/head/day"],
  };
  if (unit === target || aliases[target]?.includes(unit)) value = raw;
  else if (target.startsWith("%") && unit === "%") value = raw;
  else if (target === "kwh" && unit === "mwh") value = raw * 1000;
  else if (target === "kwh/mjfuel" && unit === "kwh/mj") value = raw;
  else if (
    (field.key === "kwh" && ["kwh", "mwh"].includes(unit)) ||
    (field.key === "ng" && ["mj", "gj"].includes(unit))
  ) {
    if (!(Number.isFinite(outputMj) && outputMj > 0))
      return {
        needsOutput: true,
        reason:
          "Enter fuel output in MJ for this same facility, reporting period and energy basis.",
      };
    value = (raw * (["mwh", "gj"].includes(unit) ? 1000 : 1)) / outputMj;
  } else return { reason: "Unit or energy basis differs from the calculator. Review manually." };
  if (!Number.isFinite(value) || Math.abs(value) > 1e15)
    return { reason: "Value exceeds the supported range." };
  if (
    (value < 0 &&
      [
        "ng",
        "kwh",
        "volume",
        "km",
        "kg",
        "grid",
        "gasfactor",
        "truckfactor",
        "electricity",
        "naturalGas",
        "diesel",
        "injected",
      ].includes(field.key)) ||
    (target.startsWith("%") && (value < 0 || value > 100)) ||
    (target.startsWith("fraction") && (value < 0 || value > 1)) ||
    (field.key === "months" && (!Number.isInteger(value) || value < 1 || value > 12))
  )
    return { reason: "Value is outside the field range." };
  return { value };
}
