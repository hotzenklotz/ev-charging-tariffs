import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseCez } from "../src/providers/cz/cez.ts";
import { parseEon } from "../src/providers/cz/eon.ts";
import { parseMol, parseOmv, parseOrlen, parseShell } from "../src/providers/cz/fuel.ts";
import { parseInnogy } from "../src/providers/cz/innogy.ts";
import { parseLidl } from "../src/providers/cz/lidl.ts";
import { parsePreAdhoc, parsePreTariff } from "../src/providers/cz/pre.ts";
import { parseTeplarnyBrno } from "../src/providers/cz/teplarny-brno.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/cz/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[], version = 0) =>
  Object.fromEntries(ts.map((t) => [t.id, t.versions[version]!.energy.map((e) => e.price)]));
const fees = (t: ParsedTariff, version = 0) => {
  const fee = t.versions[version]!.blocking_fee;
  return "rules" in fee ? fee.rules.map((r) => [r.per_minute, r.after_minutes]) : fee.status;
};

test("ČEZ: prices per power class, outdated once a newer price list applies", () => {
  const html = file("cez.html");
  const t = parseCez(html, "2026-12-30");
  assert.deepEqual(prices(t), {
    "cez-basic": [9.9, 12.9, 15.9], "cez-standard": [9.9, 12.4, 12.4], "cez-premium": [9.9, 11.4, 11.4], "cez-adhoc": [11.9, 16.9, 22.9],
  });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [undefined, 100, 300, undefined]);
  assert.deepEqual(t.map((x) => x.versions[0]!.valid_from), ["2026-11-01", "2026-11-01", "2026-11-01", "2026-11-03"]);
  assert.deepEqual(fees(t[0]!), [[2, 480], [2, 90], [2, 45], [2, 10]]); // the last one after charging
  assert.throws(() => parseCez(html, "2027-01-01"), NeedsReview);
  assert.throws(() => parseCez(html.replaceAll("včetně DPH", "bez DPH"), "2026-12-30"), /header/);
  assert.throws(() => parseCez(html.replaceAll("≥ 150 kW", "≥ 200 kW"), "2026-12-30"), /150 kW/);
});

test("PRE: prices, base fee and free minutes", () => {
  const [start, gold, night] = ["Start", "Gold", "Night"].map((n) => parsePreTariff(file(`pre-${n.toLowerCase()}.html`), n));
  const adhoc = parsePreAdhoc(file("pre-adhoc.html"));
  assert.deepEqual(prices([start!, gold!, night!, adhoc]), {
    "pre-start": [9, 12, 14], "pre-gold": [7, 10, 12], "pre-night": [8, 11, 13], "pre-adhoc": [10, 13, 15],
  });
  assert.deepEqual([start, gold, night].map((t) => t!.versions[0]!.base_fee?.amount), [undefined, 150, 300]);
  assert.deepEqual([start, gold, night].map((t) => t!.eligibility?.type), [undefined, "energy_contract", undefined]);
  assert.deepEqual(fees(start!), [[1, 180], [2, 60], [2, 30]]);
  assert.deepEqual(fees(night!), [[0.5, 240], [1, 60], [2, 30]]);
  assert.partialDeepStrictEqual(night!.versions[0]!.blocking_fee, { rules: [{ time: { from: "06:00", to: "22:00" } }] });
  assert.deepEqual(fees(adhoc), [[1, 180], [2, 60], [2, 30]]);
  const [silver, platinum] = ["Silver", "Platinum"].map((n) => parsePreTariff(file(`pre-${n.toLowerCase()}.html`), n));
  assert.deepEqual(prices([silver!, platinum!]), { "pre-silver": [8, 11, 13], "pre-platinum": [7, 10, 11] });
  assert.deepEqual([silver, platinum].map((t) => t!.versions[0]!.base_fee?.amount), [150, 300]);
  assert.deepEqual(fees(silver!), [[0.5, 180], [1, 60], [2, 30]]);
  assert.deepEqual(fees(platinum!), [[0.5, 240], [1, 90], [2, 60]]);
  assert.throws(() => parsePreTariff(file("pre-start.html"), "Silver"), /base fee/);
  assert.throws(() => parsePreTariff(file("pre-gold.html").replace("Exkluzivně", "Nejen"), "Gold"), /eligibility/);
  assert.throws(() => parsePreAdhoc(file("pre-adhoc.html").replaceAll("Kč/kWh", "Kč/min")), /prices/);
});

test("E.ON: day and night prices per power group", () => {
  const html = file("eon.html");
  const t = parseEon(html);
  assert.deepEqual(prices(t), { "eon-registered": [9.5, 13, 16.9, 8, 10, 12], "eon-adhoc": [10.5, 14.5, 20, 8.5, 11, 14] });
  const { energy } = t[0]!.versions[0]!;
  assert.deepEqual([energy[0]!.time, energy[3]!.time], [{ from: "08:00", to: "20:00" }, { from: "20:00", to: "08:00" }]);
  assert.deepEqual(fees(t[0]!), [[2, 480], [2, 120], [2, 60], [2, 30]]);
  assert.equal(fees(t[1]!), "unknown");
  assert.throws(() => parseEon(html.replace("(101-200 kW)", "(101-150 kW)")), /Skupina 2/);
  assert.throws(() => parseEon(html.replace("ZDARMA", "50 Kč")), /Měsíční poplatek/);
});

test("Teplárny Brno: current and announced prices", () => {
  const html = file("teplarny-brno.html");
  const t = parseTeplarnyBrno(html);
  assert.deepEqual(t[0]!.versions.map((v) => v.valid_from), ["2027-01-01", "2026-01-01"]);
  assert.deepEqual(prices(t), { "teplarny-brno-registered": [9.5, 10.5], "teplarny-brno-adhoc": [13, 17.8] });
  assert.deepEqual(prices(t, 1), { "teplarny-brno-registered": [8.3, 10.5], "teplarny-brno-adhoc": [13, 17.8] });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.energy[1]!, { price_max: 12.5, precision: "range" });
  assert.deepEqual(fees(t[0]!), [[1, 240], [1, 60]]);
  const dcTime = (version: number) => {
    const fee = t[0]!.versions[version]!.blocking_fee;
    return "rules" in fee ? fee.rules[1]!.time : null;
  };
  assert.deepEqual([dcTime(0), dcTime(1)], [undefined, { from: "07:00", to: "19:00" }]);
  assert.throws(() => parseTeplarnyBrno(html.replace("12,50 Kč/kWh", "od 12,50 Kč/kWh")), /DC stations/);
});

test("Lidl: Lidl Plus price", () => {
  const html = file("lidl.html");
  assert.deepEqual(prices(parseLidl(html)), { "lidl-plus": [7, 10] });
  assert.throws(() => parseLidl(html.replace("DC:", "HPC:")), /prices/);
});

test("MOL: prices with and without registration", () => {
  const html = file("mol.html");
  const t = parseMol(html);
  assert.deepEqual(prices(t), { "mol-registered": [8.3, 13, 14], "mol-adhoc": [10, 14.5, 15.5] });
  assert.deepEqual(fees(t[0]!), [[0.5, 30]]);
  assert.throws(() => parseMol(html.replace("AŽ DO 99 KW", "AŽ DO 50 KW")), /columns/);
});

test("OMV: prices per tariff, no blocking fee without the app", () => {
  const html = file("omv.html");
  const t = parseOmv(html);
  assert.deepEqual(prices(t), { "omv-flow": [17.9], "omv-boost": [16.9], "omv-adhoc": [18.7] });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [undefined, 79, undefined]);
  assert.deepEqual(t.map((x) => fees(x)), [[[2, 45]], [[2, 45]], "none"]);
  assert.throws(() => parseOmv(html.replaceAll("včetně DPH", "bez DPH")), /HPC/);
  assert.throws(() => parseOmv(html.replace("Monthly fee", "Fee")), /rows/);
});

test("Shell: range over all locations", () => {
  const json = file("shell.json");
  const [v] = parseShell(json)[0]!.versions;
  assert.deepEqual(v!.energy, [{ price: 10, price_max: 15, precision: "range" }]);
  assert.match(v!.notes!, /10 CZK at 2 of 28, 15 CZK at 26 of 28/);
  assert.throws(() => parseShell(json.replace("<td>10 Kč</td>", "<td>dle dohody</td>")), /Shell: price of/);
  assert.throws(() => parseShell(json.replace("včetně DPH", "bez DPH")), /column/);
});

test("ORLEN and innogy: single ad hoc price", () => {
  const [orlen, innogy] = [file("orlen.html"), file("innogy.html")];
  assert.deepEqual(prices(parseOrlen(orlen)), { "orlen-adhoc": [11] });
  assert.throws(() => parseOrlen(orlen.replace("nyní za", "nyní od")), /price/);
  assert.partialDeepStrictEqual(parseInnogy(innogy)[0]!.versions[0]!.energy, [{ price: 10.9, precision: "from" }]);
  assert.throws(() => parseInnogy(innogy.replace("s DPH", "bez DPH")), /price/);
});
