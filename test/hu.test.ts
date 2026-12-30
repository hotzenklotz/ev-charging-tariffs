import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { hungarianDate } from "../src/providers/hu/common.ts";
import { parseDriveon, parseEdri } from "../src/providers/hu/eon.ts";
import { parseMol, parseOmv, parseShell } from "../src/providers/hu/fuel.ts";
import { parseLidl } from "../src/providers/hu/lidl.ts";
import { parseMobiliti } from "../src/providers/hu/mobiliti.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/hu/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));
const fees = (t: ParsedTariff) => {
  const fee = t.versions[0]!.blocking_fee;
  return "rules" in fee ? fee.rules.map((r) => [r.per_minute, r.after_minutes]) : fee.status;
};

test("Mobiliti: ranges from the overview, checked against the pages of Mobiliti", () => {
  const [own, vip, overview] = [file("mobiliti.html"), file("mobiliti-vip.html"), file("evclub.html")];
  const t = parseMobiliti(own, vip, overview, "2026-12-30");
  assert.deepEqual(t.map((x) => x.versions[0]!.energy.map((e) => [e.price, e.price_max])), [
    [[170, 330], [170, 330], [138, 330]], [[144, 304], [144, 304], [112, 304]],
  ]);
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee), [null, { amount: 2990, per: "month" }]);
  assert.match(t[0]!.versions[0]!.notes!, /AC 225, DC below 50 kW 225, DC from 50 kW 250, DC from 150 kW 269 HUF/);
  assert.equal(t[0]!.versions[0]!.source.method, "third_party");
  assert.throws(() => parseMobiliti(own, vip, overview, "2027-02-19"), NeedsReview);
  assert.throws(() => parseMobiliti(own.replace("ar-202611", "ar-202701"), vip, overview, "2027-01-05"), NeedsReview);
  assert.throws(() => parseMobiliti(own.replace("243 Ft", "253 Ft"), vip, overview, "2026-12-30"), NeedsReview);
  assert.throws(() => parseMobiliti(own, vip.replaceAll("bruttó", "nettó"), overview, "2026-12-30"), /VIP discount/);
  assert.throws(() => parseMobiliti(own, vip, overview.replace("<th>AC</th>", "<th>DC</th>"), "2026-12-30"), /columns/);
});

test("MOL: prices per power class for loyalty members, registered and ad hoc customers", () => {
  const html = file("mol.html");
  const t = parseMol(html);
  assert.deepEqual(prices(t), { "mol-move": [149, 259, 279], "mol-registered": [159, 269, 289], "mol-adhoc": [169, 289, 299] });
  assert.deepEqual(t.map(fees), [[[0.5, 30]], [[0.5, 30]], [[0.5, 30]]]);
  assert.equal(t[0]!.eligibility?.type, "membership");
  assert.throws(() => parseMol(html.replace("99 KW", "49 KW")), /columns/);
  assert.throws(() => parseMol(html.replace("Regisztráltál már", "Akció")), /blocking fee/);
});

test("E.ON Drive: day and night prices, both pages have to agree", () => {
  const [html, terms] = [file("edri.html"), file("edri-terms.html")];
  const [t] = parseEdri(html, terms);
  assert.deepEqual(prices([t!]), { "eon-adhoc": [199, 249, 299, 149, 187, 224] });
  assert.equal(t!.versions[0]!.valid_from, "2026-01-17");
  assert.deepEqual(t!.versions[0]!.energy[4], {
    price: 187, precision: "exact", current: "DC", power_kw: { over: 50, up_to: 150 }, time: { from: "22:00", to: "07:00" },
  });
  assert.deepEqual(fees(t!), [[49, 15], [99, 5]]);
  assert.partialDeepStrictEqual(t!.versions[0]!.blocking_fee, { rules: [{ after_charging: true, time: { from: "07:00", to: "22:00" } }, { after_charging: true }] });
  assert.throws(() => parseEdri(html.replace("249", "259"), terms), /different prices/);
  assert.throws(() => parseEdri(html, terms.replace("napszaktól függetlenül", "")), /idle fee/);
});

test("drivE.ON: prices in attributes, blocking fee in Budapest only", () => {
  const html = file("driveon.html");
  const [t] = parseDriveon(html);
  assert.deepEqual(prices([t!]), { "eon-myenergy-app": [199, 199, 299] });
  assert.equal(t!.versions[0]!.blocking_fee.status, "possible");
  assert.deepEqual(fees(t!), [[8, 240], [18, 60]]);
  assert.throws(() => parseDriveon(html.replace("bruttó", "nettó")), /VAT/);
  assert.throws(() => parseDriveon(html.replace("299 Ft/kWh", "319 Ft/kWh")), /differ/);
});

test("Lidl: app and web price", () => {
  const html = file("lidl.html");
  assert.deepEqual(prices(parseLidl(html)), { "lidl-plus": [149, 179], "lidl-adhoc": [199, 229] });
  assert.throws(() => parseLidl(html.replace("weboldalon", "terminálon")), /prices/);
});

test("OMV: price page and FAQ have to agree", () => {
  const [html, faq] = [file("omv.html"), file("omv-faq.html")];
  const t = parseOmv(html, faq);
  assert.deepEqual(prices(t), { "omv-premium-plus": [209], "omv-premium": [279], "omv-adhoc": [299] });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [4499, undefined, undefined]);
  assert.deepEqual(fees(t[2]!), [[27, 120], [27, 480]]);
  assert.throws(() => parseOmv(html.replace("279 Ft", "289 Ft"), faq), /different prices/);
  assert.throws(() => parseOmv(html, faq.replace("bruttó 299", "299")), /ad hoc/);
});

test("Shell: ad hoc prices per power class", () => {
  const json = file("shell.json");
  const t = parseShell(json);
  assert.deepEqual(prices(t), { "shell-adhoc": [199, 289, 299] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [undefined, { up_to: 100 }, { at_least: 150 }]);
  assert.throws(() => parseShell(json.replaceAll("(bruttó)", "(nettó)")), /AC/);
  assert.throws(() => parseShell(json.replace("legalább 150 kW", "legalább 200 kW")), /150 kW/);
});

test("Hungarian dates", () => {
  assert.equal(hungarianDate("2026. 01. 17"), "2026-01-17");
  assert.equal(hungarianDate("2026. december 2"), "2026-12-02");
  assert.throws(() => hungarianDate("2026. decembre 2"), /Cannot read/);
});
