import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { EIA_SERIES, fetchEiaSeries } from "../src/features/markets/official/eia.server.ts";

const realFetch = globalThis.fetch;
const realError = console.error;
afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
  delete process.env.EIA_API_KEY;
});

const DAY = 86_400_000;
const START = Date.UTC(2000, 0, 3);
const rows = Array.from({ length: 5_020 }, (_, i) => ({
  period: new Date(START + i * DAY).toISOString().slice(0, 10),
  value: i === 7 ? null : i % 2 ? String(50 + i / 100) : 50 + i / 100,
}));
const page = Array.from(
  { length: 3 },
  (_, week) =>
    `<tr>\n<td class='B6'>&nbsp;&nbsp;2026 Dec-${String(7 + week * 7).padStart(2, " ")} to Dec-${11 + week * 7}</td>` +
    [1, 2, 3, 4, 5].map((day) => `<td class='B3'>${80 + week + day / 10}</td>`).join("") +
    "</tr>",
).join("\n");

function stub({ api }) {
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(input);
    calls.push({ url, headers: new Headers(init?.headers) });
    if (url.hostname === "fred.stlouisfed.org") {
      return new Response("DATE," + url.searchParams.get("id") + "\n" +
        Array.from({ length: 15 }, (_, i) =>
          new Date(Date.UTC(2026, 11, 7 + i)).toISOString().slice(0, 10) + "," + (80 + i / 10)
        ).join("\n"));
    }
    if (url.hostname !== "api.eia.gov") return new Response(page);
    return api(url);
  };
  return calls;
}
const serve = (url) => {
  const offset = Number(url.searchParams.get("offset"));
  const length = Number(url.searchParams.get("length"));
  return Response.json({
    response: { total: rows.length, data: rows.slice(offset, offset + length) },
  });
};

test("with a key, prices come from the EIA API with every page of history", async () => {
  process.env.EIA_API_KEY = "test-key";
  const calls = stub({ api: serve });
  const series = await fetchEiaSeries(EIA_SERIES.wti);
  assert.equal(calls.length, 2);
  assert.equal(series.points.length, rows.length - 1);
  assert.deepEqual(series.points[0], { t: START, c: 50 });
  assert.deepEqual(series.points.at(-1), { t: START + 5_019 * DAY, c: 100.19 });
  for (const { url, headers } of calls) {
    assert.equal(url.hostname, "api.eia.gov");
    assert.equal(url.searchParams.get("api_key"), "test-key");
    assert.equal(headers.get("x-api-key"), null);
  }
  assert.match(series.sourceUrl, /^https:\/\/www\.eia\.gov\/dnav\//);
});

test("an API failure or a short history falls back to FRED EIA data", async () => {
  process.env.EIA_API_KEY = "test-key";
  console.error = () => {};
  const short = (url) =>
    url.searchParams.get("offset") === "0"
      ? serve(url)
      : Response.json({ response: { total: rows.length, data: [] } });
  for (const api of [() => new Response("", { status: 429 }), short]) {
    stub({ api });
    const series = await fetchEiaSeries(EIA_SERIES.brent);
    assert.equal(series.points.length, 15);
    assert.deepEqual(series.points.at(-1), { t: Date.UTC(2026, 11, 21), c: 81.4 });
    assert.match(series.sourceUrl, /fred.stlouisfed.org/);
  }
});

test("without a key, the FRED EIA series is read", async () => {
  delete process.env.EIA_API_KEY;
  const calls = stub({ api: serve });
  await fetchEiaSeries(EIA_SERIES.henryHub);
  assert.deepEqual(
    calls.map(({ url }) => url.hostname),
    ["fred.stlouisfed.org"],
  );
});
