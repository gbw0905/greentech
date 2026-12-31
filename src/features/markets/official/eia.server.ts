/**
 * U.S. Energy Information Administration daily spot prices.
 *
 * EIA data is public domain (https://www.eia.gov/about/copyrights_reuse.php);
 * attribution to EIA is requested.
 *
 * With `EIA_API_KEY` set we read EIA's open data API, which is meant for
 * servers. eia.gov's own pages answer some server requests with 403.
 * Without a key, or if the API fails, we read the public "dnav" history tables.
 * Each row there is one week, Monday to Friday, five values.
 */
import type { OfficialSeries, PricePoint } from "./types";

export interface EiaSeriesDef {
  id: string;
  /** Path under https://www.eia.gov/dnav/ */
  path: string;
  /** Series id in the open data API (https://api.eia.gov/v2/seriesid/). */
  apiId: string;
  fredId: string;
}

export const EIA_SERIES = {
  wti: { id: "eia:wti", path: "pet/hist/RWTCD.htm", apiId: "PET.RWTC.D", fredId: "DCOILWTICO" },
  brent: { id: "eia:brent", path: "pet/hist/RBRTED.htm", apiId: "PET.RBRTE.D", fredId: "DCOILBRENTEU" },
  henryHub: { id: "eia:henry-hub", path: "ng/hist/rngwhhdD.htm", apiId: "NG.RNGWHHD.D", fredId: "DHHNGSP" },
  ulsd: {
    id: "eia:nyh-ulsd",
    path: "pet/hist/EER_EPD2DXL0_PF4_Y35NY_DPGD.htm",
    apiId: "PET.EER_EPD2DXL0_PF4_Y35NY_DPG.D", fredId: "DDFUELNYH",
  },
  jet: {
    id: "eia:usgc-jet",
    path: "pet/hist/EER_EPJK_PF4_RGC_DPGD.htm",
    apiId: "PET.EER_EPJK_PF4_RGC_DPG.D", fredId: "DJFUELUSGULF",
  },
} as const satisfies Record<string, EiaSeriesDef>;

export const eiaUrl = (def: EiaSeriesDef) => `https://www.eia.gov/dnav/${def.path}`;

const MONTHS: Record<string, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};
const DAY = 86_400_000;

/** Parse an EIA daily history table into points (oldest first). */
export function parseEiaDailyHtml(html: string): {
  points: PricePoint[];
  releasedAt: number | null;
} {
  const points: PricePoint[] = [];
  const rows = html.match(/<tr>\s*<td class='B6'>[\s\S]*?<\/tr>/g) ?? [];
  for (const row of rows) {
    const label = /<td class='B6'>(?:&nbsp;)*\s*(\d{4})\s+([A-Z][a-z]{2})-\s*(\d{1,2})\s+to/.exec(
      row,
    );
    if (!label) continue;
    const month = MONTHS[label[2]!];
    if (month === undefined) continue;
    const start = Date.UTC(Number(label[1]), month, Number(label[3]));
    const cells = [...row.matchAll(/<td class='B3'>([^<]*)<\/td>/g)].map((m) => m[1]!.trim());
    cells.slice(0, 5).forEach((cell, index) => {
      const value = Number(cell.replace(/,/g, ""));
      if (cell !== "" && Number.isFinite(value)) points.push({ t: start + index * DAY, c: value });
    });
  }
  points.sort((a, b) => a.t - b.t);
  const release = /Release Date:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(html);
  const releasedAt = release
    ? Date.UTC(Number(release[3]), Number(release[1]) - 1, Number(release[2]))
    : null;
  return { points, releasedAt };
}

const API_PAGE = 5_000;

async function fetchEiaApiPage(def: EiaSeriesDef, apiKey: string, offset: number) {
  const query = new URLSearchParams({
    "sort[0][column]": "period",
    "sort[0][direction]": "asc",
    offset: String(offset),
    length: String(API_PAGE),
    api_key: apiKey,
  });
  const res = await fetch(`https://api.eia.gov/v2/seriesid/${def.apiId}?${query}`, {
    // EIA requires api_key in the query string and does not read it from headers.
    // Avoid logging this URL, including in error reports.
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`EIA API ${def.id} returned ${res.status}`);
  const { response } = (await res.json()) as {
    response?: {
      total?: number | string;
      data?: { period: string; value: number | string | null }[];
    };
  };
  const rows = response?.data ?? [];
  const points: PricePoint[] = [];
  for (const { period, value } of rows) {
    const t = Date.parse(period);
    const c = value === null || value === "" ? NaN : Number(value);
    if (Number.isFinite(t) && Number.isFinite(c)) points.push({ t, c });
  }
  return { points, rows: rows.length, total: Number(response?.total ?? 0) };
}

async function fetchEiaApiSeries(def: EiaSeriesDef, apiKey: string): Promise<OfficialSeries> {
  const first = await fetchEiaApiPage(def, apiKey, 0);
  const offsets: number[] = [];
  for (let offset = API_PAGE; offset < first.total; offset += API_PAGE) offsets.push(offset);
  const rest = await Promise.all(offsets.map((offset) => fetchEiaApiPage(def, apiKey, offset)));
  const pages = [first, ...rest];
  // A short read would silently drop the newest prices, so treat it as a failure.
  if (pages.reduce((sum, page) => sum + page.rows, 0) < first.total)
    throw new Error(`EIA API ${def.id}: incomplete history`);
  const points = pages.flatMap((page) => page.points).sort((a, b) => a.t - b.t);
  if (points.length < 10) throw new Error(`EIA API ${def.id}: no prices returned`);
  return { id: def.id, points, releasedAt: null, sourceUrl: eiaUrl(def) };
}

async function fetchEiaPageSeries(def: EiaSeriesDef): Promise<OfficialSeries> {
  const url = eiaUrl(def);
  const res = await fetch(url, {
    headers: { "User-Agent": "GlobalBioenergyWatch/1.0 (+official price data)" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`EIA ${def.id} returned ${res.status}`);
  const { points, releasedAt } = parseEiaDailyHtml(await res.text());
  if (points.length < 10) throw new Error(`EIA ${def.id}: no rows parsed`);
  return { id: def.id, points, releasedAt, sourceUrl: url };
}

/** FRED republishes these EIA spot prices without an API key. */
async function fetchFredEiaSeries(def: EiaSeriesDef): Promise<OfficialSeries> {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${def.fredId}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`FRED ${def.id} returned ${res.status}`);
  const points: PricePoint[] = [];
  for (const line of (await res.text()).split(/\r?\n/).slice(1)) {
    const match = /^(\d{4}-\d{2}-\d{2}),([0-9]+(?:\.[0-9]+)?)$/.exec(line.trim());
    if (!match) continue;
    const t = Date.parse(match[1]!);
    if (Number.isFinite(t)) points.push({ t, c: Number(match[2]) });
  }
  if (points.length < 10) throw new Error(`FRED ${def.id}: no prices parsed`);
  return { id: def.id, points, releasedAt: null,
    sourceUrl: `https://fred.stlouisfed.org/series/${def.fredId}` };
}

export async function fetchEiaSeries(def: EiaSeriesDef): Promise<OfficialSeries> {
  const apiKey = process.env["EIA_API_KEY"]?.trim();
  if (apiKey) {
    try {
      return await fetchEiaApiSeries(def, apiKey);
    } catch (error) {
      console.error(`official-prices: ${def.id} API read failed, trying FRED`, error);
    }
  }
  try {
    return await fetchFredEiaSeries(def);
  } catch (error) {
    console.error(`official-prices: ${def.id} FRED read failed, trying EIA public page`, error);
    return fetchEiaPageSeries(def);
  }
}
