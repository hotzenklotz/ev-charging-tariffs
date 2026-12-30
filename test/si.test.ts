import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseGremo } from "../src/providers/si/gremo.ts";
import { parseEnertec, parseGenI, parseMol } from "../src/providers/si/networks.ts";
import { parsePetrol } from "../src/providers/si/petrol.ts";
import { parseMegatel, parseMooncharge } from "../src/providers/si/reviewed.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/si/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));
const fees = (t: ParsedTariff) => {
  const fee = t.versions[0]!.blocking_fee;
  return "rules" in fee ? fee.rules.map((r) => [r.per_minute, r.after_minutes]) : fee.status;
};
/** Fails if the text is missing, so that no test passes because of a replacement without effect. */
const change = (html: string, from: string, to: string) => {
  assert.ok(html.includes(from), `"${from}" is not in the excerpt`);
  return html.replace(from, to);
};

test("Petrol: prices in Slovenia and discount of the plans", () => {
  const [html, plans] = [file("petrol.html"), file("petrol-plans.html")];
  const t = parsePetrol(html, plans);
  assert.deepEqual(prices(t), {
    "petrol-registered": [0.37, 0.47, 0.66], "petrol-adhoc": [0.41, 0.51, 0.73],
    "petrol-onecharge-m": [0.3145, 0.3995, 0.561], "petrol-onecharge-l": [0.296, 0.376, 0.528], "petrol-onecharge-xl": [0.2775, 0.3525, 0.495],
  });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [undefined, undefined, 2.99, 12.99, 19.99]);
  assert.deepEqual(t.map((x) => x.versions[0]!.valid_from), ["2025-11-01", "2025-11-01", null, null, null]);
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 22 }, { over: 22, up_to: 50 }, { over: 50 }]);
  for (const x of t) assert.deepEqual(fees(x), [[0.04, 180], [0.08, 60], [0.15, 40]]);
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.blocking_fee, { rules: [{ time: { from: "07:00", to: "20:00" } }, {}, {}] });
  // The table for Croatia looks the same and must not be used instead.
  assert.throws(() => parsePetrol(change(html, "električnih vozil - Slovenija", "električnih vozil"), plans), /price table for Slovenia/);
  assert.throws(() => parsePetrol(change(html, "0,66 €/kWh", "od 0,66 €/kWh"), plans), /price table for Slovenia/);
  assert.throws(() => parsePetrol(change(html, "vključujejo DDV", "ne vključujejo DDV"), plans), /price table for Slovenia/);
  assert.throws(() => parsePetrol(html, change(plans, "12,99 € / mesec", "12,99 € / leto")), /OneCharge L/);
});

test("Gremo na elektriko: prices per zone of the current price list", () => {
  const html = file("gremo.html");
  const t = parseGremo(html);
  assert.deepEqual(prices(t), {
    "gremo-registered": [0.35, 0.45, 0.55, 0.45, 0.5, 0.65, 0.19, 0.35, 0.45],
    "gremo-adhoc": [0.45, 0.55, 0.65, 0.45, 0.65, 0.7, 0.19, 0.45, 0.55],
    "gremo-optimised": [0.34],
  });
  const [registered, , optimised] = t.map((x) => x.versions[0]!);
  assert.equal(registered!.valid_from, "2026-12-01");
  assert.deepEqual(registered!.energy.map((e) => [e.location!.id, e.session_fee]),
    ["cona-1", "cona-2", "cona-3"].flatMap((zone) => [[zone, 0.5], [zone, 1], [zone, 1]]));
  assert.deepEqual(fees(t[0]!), [[0.03, 180], [0.03, 90], [0.06, 60]]);
  assert.partialDeepStrictEqual(registered!.blocking_fee, { rules: [{ time: { from: "06:00", to: "19:00" } }, {}, {}] });
  assert.equal(optimised!.energy[0]!.location!.id, "cona-2");
  assert.deepEqual(fees(t[2]!), [[0.03, 180]]);
  assert.throws(() => parseGremo(change(html, "Veljavnost od 1. 12. 2026", "Veljavnost od 1. 1. 2027")), /current price list/);
  assert.throws(() => parseGremo(change(html, "CONA&nbsp;2", "CONA&nbsp;4")), /Cona 2/);
  assert.throws(() => parseGremo(change(html, "DC nad 40 kW", "DC nad 50 kW")), /DC nad 40 kW in Cona 1/);
  assert.throws(() => parseGremo(html.replace(/0,06 &euro;(\s*<\/td>\s*<td>\s*)0,06 &euro;/, "0,07 &euro;$10,07 &euro;")), /differ between the zones/);
});

test("MOL: prices with and without registration, usage fee", () => {
  const html = file("mol.html");
  const t = parseMol(html);
  assert.deepEqual(prices(t), { "mol-registered": [0.35, 0.45, 0.7], "mol-adhoc": [0.45, 0.55, 0.8] });
  assert.deepEqual(t.map((x) => x.kind), ["registered", "adhoc"]);
  assert.deepEqual(fees(t[0]!), [[0.01, 30]]);
  assert.throws(() => parseMol(change(html, "do 99 kW", "do 149 kW")), /columns/);
  assert.throws(() => parseMol(change(html, "0,55", "od 0,55")), /NEREGISTRIRANI/);
});

test("Enertec: regular prices and the one at Hofer stores", () => {
  const html = file("enertec.html");
  const t = parseEnertec(html);
  assert.deepEqual(prices(t), { "enertec-registered": [0.35, 0.52, 0.67, 0.47] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.location?.id), [undefined, undefined, undefined, "hofer"]);
  assert.equal(t[0]!.versions[0]!.valid_from, "2025-02-09");
  assert.equal(fees(t[0]!), "unknown");
  const ended = html.replace(/<tr>(?:(?!<tr>)[\s\S])*?Hofer[\s\S]*?<\/tr>/, "").replace(/\*Promocijska[^<]*/, "");
  assert.deepEqual(prices(parseEnertec(ended)), { "enertec-registered": [0.35, 0.52, 0.67] });
  assert.doesNotMatch(parseEnertec(ended)[0]!.versions[0]!.notes!, /Hofer/);
  assert.throws(() => parseEnertec(change(html, "v Sloveniji", "na Hrvaškem")), /price table/);
  assert.throws(() => parseEnertec(change(html, "0,67 EUR/kWh", "0,67 EUR/min")), /price table/);
});

test("GEN-I: gross prices at its own stations", () => {
  const html = file("gen-i.html");
  const t = parseGenI(html);
  assert.partialDeepStrictEqual(t[0]!.versions[0]!, { valid_from: "2026-06-22", energy: [{ price: 0.45, session_fee: 0.5, current: "AC" }] });
  assert.deepEqual(fees(t[0]!), [[0.05, 300]]);
  assert.throws(() => parseGenI(change(html, "z 22% DDV", "z 25% DDV")), /price table/);
  assert.throws(() => parseGenI(change(html, "5 ur", "5 minut")), /price table/);
});

test("MOONcharge: reviewed PDF tariffs and NeedsReview when PDF link changes", () => {
  const html = file("mooncharge.html");
  const t = parseMooncharge(html);
  assert.deepEqual(prices(t), { "mooncharge-app": [0.35, 0.45, 0.65], "mooncharge-adhoc": [0.5, 0.55, 0.75] });
  assert.equal(t[0]!.versions[0]!.valid_from, "2026-12-28");
  assert.equal(t[0]!.versions[0]!.source.method, "reviewed");
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.session_fee), [0.5, 1, 1]);
  assert.deepEqual(fees(t[0]!), [[0.025, 180], [0.25, 60]]);
  assert.deepEqual(fees(t[1]!), [[0.025, 180], [0.25, 180]]);
  assert.throws(() => parseMooncharge(change(html, "12-2026-V2.pdf", "01-2027-V1.pdf")), NeedsReview);
  assert.throws(() => parseMooncharge("<html><body></body></html>"), /not found unambiguously/);
});

test("MegaTel: reviewed PDF tariffs and NeedsReview when PDF link changes", () => {
  const html = file("megatel.html");
  const t = parseMegatel(html);
  assert.deepEqual(prices(t), { "megatel-registered": [0.45, 0.5, 0.65], "megatel-adhoc": [0.45, 0.65, 0.7] });
  assert.equal(t[0]!.versions[0]!.valid_from, "2026-12-01");
  assert.equal(t[0]!.versions[0]!.source.method, "reviewed");
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.session_fee), [0.5, 1, 1]);
  assert.deepEqual(fees(t[0]!), [[0.04, 180], [0.08, 90], [0.1, 60]]);
  assert.throws(() => parseMegatel(change(html, "1.12.2026.pdf", "1.1.2027.pdf")), NeedsReview);
  assert.throws(() => parseMegatel("<html><body></body></html>"), /not found unambiguously/);
});
