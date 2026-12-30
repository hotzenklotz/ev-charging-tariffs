import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseQ8, parseShell } from "../src/providers/be/fuel.ts";
import { parseAntwerp, parseEnergyVision, parseInterparking, parseSparki } from "../src/providers/be/networks.ts";
import { parseAldi, parseDats24, parseLidl } from "../src/providers/be/retail.ts";
import { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/be/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [ParsedTariff.parse(t).id, t.versions[0]!.energy.map((e) => e.price)]));
/** Replaces text that must exist, so that a test cannot pass by accident. */
const change = (text: string, from: string, to: string) => {
  assert.ok(text.includes(from), from);
  return text.replaceAll(from, to);
};

test("DATS 24: card with base fee, bank card without", () => {
  const html = file("dats24.html");
  const t = parseDats24(html);
  assert.deepEqual(prices(t), { "dats24-card": [0.4, 0.6], "dats24-adhoc": [0.53, 0.73] });
  assert.deepEqual(t[0]!.versions[0]!.base_fee, { amount: 1.99, per: "month" });
  assert.deepEqual(t.map((x) => x.versions[0]!.blocking_fee.status), ["none", "unknown"]);
  assert.throws(() => parseDats24(change(html, "incl. BTW", "excl. BTW")), /price/);
  assert.throws(() => parseDats24(change(html, "rotatietarief", "boetes")), /other fees/);
});

test("Lidl: app and website, without the temporary coupon", () => {
  const html = file("lidl.html");
  assert.deepEqual(prices(parseLidl(html)), { "lidl-plus": [0.38, 0.55], "lidl-adhoc": [0.5, 0.7] });
  assert.throws(() => parseLidl(change(html, "0,55€/kWh", "vanaf 0,55€/kWh")), /Lidl Plus/);
});

test("ALDI: prices by power", () => {
  const html = file("aldi.html");
  const t = parseAldi(html);
  assert.deepEqual(prices(t), { "aldi-nord-adhoc": [0.55, 0.7] });
  assert.deepEqual(t[0]!.versions[0]!.energy[1]!.power_kw, { at_least: 60, up_to: 120 });
  assert.throws(() => parseAldi(change(html, "11 tot 22", "11 tot 43")), /prices/);
});

test("Q8: Belgian price, not that of Luxembourg", () => {
  const html = file("q8.html");
  const t = parseQ8(html);
  assert.deepEqual(prices(t), { "q8-adhoc": [0.85] });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "none" });
  assert.throws(() => parseQ8(change(html, "85 cents per kWh (incl. VAT)", "85 cents per kWh (excl. VAT)")), /price/);
  assert.throws(() => parseQ8(change(html, "and no other costs", "")), /other costs/);
});

test("Shell: own fast chargers, no roaming prices", () => {
  const json = file("shell.json");
  const t = parseShell(json);
  assert.deepEqual(prices(t), { "shell-card": [0.69], "shell-adhoc": [0.79] });
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[0]!.session_fee), [0.35, undefined]);
  assert.deepEqual(t[0]!.versions[0]!.energy[0]!.power_kw, { over: 50 });
  assert.throws(() => parseShell(change(json, "Shell Recharge-netwerk", "Netwerk")), /prices/);
  assert.throws(() => parseShell(change(json, "transactiekosten", "kosten")), /transaction fee/);
});

test("EnergyVision: own price instead of the market average, with blocking fee", () => {
  const html = file("energyvision.html");
  const t = parseEnergyVision(html);
  assert.deepEqual(prices(t), { "energyvision-card": [0.42] });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, {
    status: "applies", rules: [{ current: "DC", power_kw: { at_least: 50 }, per_minute: 0.33, after_minutes: 45, max: null }],
  });
  assert.throws(() => parseEnergyVision(change(html, "incl. btw", "excl. btw")), /price/);
  assert.throws(() => parseEnergyVision(change(html, "per minuut", "per uur")), /blocking fee/);
});

test("Sparki: three plans", () => {
  const html = file("sparki.html");
  const t = parseSparki(html);
  assert.deepEqual(prices(t), { "sparki-free": [0.97], "sparki-go": [0.87], "sparki-full": [0.6] });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [undefined, 0.99, 14.99]);
  assert.ok(t.every((x) => x.versions[0]!.energy[0]!.precision === "from"));
  assert.throws(() => parseSparki(change(html, "Sparki Go", "Sparki Plus")), /tariff Go/);
  assert.throws(() => parseSparki(change(html, "inclusief BTW", "exclusief BTW")), /footnote/);
});

test("Interparking: extra fees only without Pcard+", () => {
  const html = file("interparking.html");
  const t = parseInterparking(html);
  assert.deepEqual(prices(t), { "interparking-pcard": [0.55], "interparking-adhoc": [0.6] });
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[0]!.session_fee), [undefined, 0.4]);
  assert.partialDeepStrictEqual(t[1]!.versions[0]!.blocking_fee, { rules: [{ per_minute: 0.01, after_minutes: 0 }] });
  assert.throws(() => parseInterparking(change(html, "Gratis", "€0.10")), /prices/);
  assert.throws(() => parseInterparking(change(html, "Behalve Parking", "Behalve in")), /exceptions/);
});

test("Antwerpen laadt: AC range over both concessions by time of day", () => {
  const html = file("antwerp.html");
  const t = parseAntwerp(html);
  assert.deepEqual(prices(t), { "antwerpen-laadt-adhoc": [0.39, 0.39, 0.73] });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.energy, [
    { price_max: 0.42, precision: "range", time: { from: "07:00", to: "22:00" } },
    { price_max: 0.4, precision: "range", time: { from: "22:00", to: "07:00" } },
    { current: "DC", precision: "exact" },
  ]);
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.blocking_fee, { rules: [
    { current: "AC", per_minute: 0.06, after_minutes: 30, after_charging: true, time: { from: "08:00", to: "20:00" } },
    { current: "DC", per_minute: 0.25, after_minutes: 10, after_charging: true },
  ] });
  assert.throws(() => parseAntwerp(change(html, "concessie 2", "concessie 4")), /concession 2/);
  assert.throws(() => parseAntwerp(html.replace("</body>", "concessie 3</body>")), /unknown concession/);
  assert.throws(() => parseAntwerp(change(html, "08:00 - 20:00", "08:00 - 22:00")), /blocking fee/);
});
