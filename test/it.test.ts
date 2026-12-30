import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEnel, parseEwiva } from "../src/providers/it/enel.ts";
import { parseDuferco, parseElectrip, parseFreeToX, parseNeogy, parsePowy } from "../src/providers/it/networks.ts";
import { parsePlenitude } from "../src/providers/it/plenitude.ts";
import { priceAt } from "../src/resolve.ts";
import type { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30, without attributes and scripts
const html = (name: string) => readFileSync(new URL(`./fixtures/it/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));
const baseFees = (ts: ParsedTariff[]) => ts.map((t) => t.versions[0]!.base_fee?.amount ?? null);
/** [current, per minute, free minutes, start of the window] */
const fees = (t: ParsedTariff | undefined) => {
  const fee = t!.versions[0]!.blocking_fee;
  return "rules" in fee ? fee.rules.map((r) => [r.current, r.per_minute, r.after_minutes, r.time?.from]) : fee.status;
};
/** Fails if the text to replace is not in the excerpt, so that the case below tests what it claims. */
function change(text: string, from: string, to: string): string {
  assert.ok(text.includes(from), `"${from}" is not in the excerpt`);
  return text.replaceAll(from, to);
}

test("Enel: day and night prices of all plans without a kWh package", () => {
  const page = html("enel");
  const t = parseEnel(page);
  assert.deepEqual(prices(t), {
    "enel-basic": [0.73, 0.57, 0.79, 0.63, 0.82],
    "enel-premium": [0.73, 0.57, 0.79, 0.63, 0.82],
    "enel-plugandgo-super": [0.68, 0.52, 0.74, 0.58, 0.77],
    "enel-plugandgo-explorer": [0.63, 0.47, 0.69, 0.53, 0.72],
  });
  assert.deepEqual(baseFees(t), [null, 25, 4, 12]);
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.per), [undefined, "year", "month", "month"]);
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.time?.from), ["07:00", "20:00", "07:00", "20:00", undefined]);
  assert.throws(() => parseEnel(change(page, "20:00-6:59", "21:00-6:59")), /Pay Per Use Basic not found/);
  assert.throws(() => parseEnel(change(page, "stazioni Enel", "stazioni di altri operatori")), /own network/);
});

test("Ewiva: card price", () => {
  const page = html("ewiva");
  assert.deepEqual(prices(parseEwiva(page)), { "ewiva-adhoc": [0.86] });
  assert.throws(() => parseEwiva(change(page, "IVA inclusa", "IVA esclusa")), /card price/);
});

test("Plenitude: prices in Italy, idle fee an hour after charging", () => {
  const page = html("plenitude");
  const t = parsePlenitude(page);
  assert.deepEqual(prices(t), { "plenitude-pay-per-use": [0.65, 0.85, 0.9] });
  assert.deepEqual(fees(t[0]), [["AC", 0.12, 60, "07:00"], ["DC", 0.2, 60, undefined], ["DC", 0.3, 60, undefined]]);
  assert.throws(() => parsePlenitude(change(page, "In Italia", "In Germania")), /price Quick/);
  assert.throws(() => parsePlenitude(change(page, "fascia 23-7", "fascia 22-7")), /idle fee/);
});

test("Powy: Italy only, activation fee for direct payment", () => {
  const page = html("powy");
  const t = parsePowy(page);
  assert.deepEqual(prices(t), { "powy-app": [0.72, 0.88, 0.92, 0.97], "powy-direct": [0.72, 0.88, 0.92, 0.97] });
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[0]!.session_fee), [undefined, 0.4]);
  assert.deepEqual(fees(t[0]), [["AC", 0.09, 60, "07:00"], ["DC", 0.19, 60, undefined], ["DC", 0.29, 60, undefined]]);
  assert.throws(() => parsePowy(change(page, "Powy in Italia, IVA inclusa", "Powy in Italia, IVA esclusa")), /prices for Italy/);
  assert.throws(() => parsePowy(change(page, 'rowspan="2"', "")), /DC\+/);
});

test("Electrip: registered users and guests, power classes from a second page", () => {
  const [page, power] = [html("electrip"), html("electrip-power")];
  const t = parseElectrip(page, power);
  assert.deepEqual(prices(t), { "electrip-registered": [0.6, 0.65, 0.75], "electrip-guest": [0.75, 0.8, 0.87] });
  assert.throws(() => parseElectrip(change(page, "Prezzi IVA inclusa", "Prezzi IVA esclusa"), power), /prices/);
  assert.throws(() => parseElectrip(page, change(power, "oltre 150 kW", "oltre 100 kW")), /power classes/);
});

test("Free To X: card prices, limit between DC and HPC from a second page", () => {
  const [page, power] = [html("free-to-x"), html("free-to-x-power")];
  const t = parseFreeToX(page, power);
  assert.deepEqual(prices(t), { "free-to-x-adhoc": [0.5, 0.65, 0.79] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [undefined, { up_to: 64 }, { over: 64 }]);
  assert.throws(() => parseFreeToX(change(page, "0,79", "da 0,79"), power), /card prices/);
  assert.throws(() => parseFreeToX(page, change(power, "potenza di", "potenza variabile fino a")), /power of Fast/);
});

test("Neogy: lower prices in Alto Adige", () => {
  const page = html("neogy");
  const t = parseNeogy(page);
  assert.deepEqual(prices(t), { "neogy-direct": [0.67, 0.79, 0.45, 0.55] });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.energy[1]!, { price_max: 0.98, precision: "range" });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.location?.id), [undefined, undefined, "alto-adige", "alto-adige"]);
  assert.throws(() => parseNeogy(change(page, "escluso l'Alto Adige", "")), /prices/);
});

test("Duferco: time slots, Sundays like nights", () => {
  const page = html("duferco");
  const t = parseDuferco(page);
  const version = { ...t[0]!.versions[0]!, valid_from: "2026-12-30", valid_from_basis: "observed" as const, valid_until: null };
  const at = (time: string, current: "AC" | "DC") => {
    const e = priceAt({ ...t[0]!, scope: "own_network", versions: [version] }, { at: new Date(`${time}+01:00`), timezone: "Europe/Rome", current, kw: 22 });
    return [e?.price, e?.price_max];
  };
  assert.deepEqual(at("2027-01-04T09:00", "AC"), [0.74, undefined]); // Monday
  assert.deepEqual(at("2027-01-04T16:00", "DC"), [0.74, 0.79]);
  assert.deepEqual(at("2027-01-04T13:00", "AC"), [0.56, undefined]);
  assert.deepEqual(at("2027-01-04T03:00", "DC"), [0.56, 0.74]);
  assert.deepEqual(at("2027-01-03T09:00", "AC"), [0.56, undefined]); // Sunday
  assert.throws(() => parseDuferco(change(page, "Tutte le tariffe sono IVA inclusa", "")), /VAT/);
  assert.throws(() => parseDuferco(change(page, "12:00-15:00", "12:00-16:00")), /prices/);
  assert.throws(() => parseDuferco(page.replace(/(Domenica e festivi[\s\S]*?)0,56/, "$10,50")), /Sunday/);
});
