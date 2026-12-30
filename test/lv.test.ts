import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseElektrum, parseEnefit, parseVirsi } from "../src/providers/lv/cenotava.ts";
import { parseEleport } from "../src/providers/lv/eleport.ts";
import { parseIgnitis } from "../src/providers/lv/ignitis.ts";
import { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const today = "2026-12-30";
const html = (name: string) => readFileSync(new URL(`./fixtures/lv/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) =>
  Object.fromEntries(ts.map((t) => [ParsedTariff.parse(t).id, t.versions[0]!.energy.map((e) => e.price_max ? [e.price, e.price_max] : e.price)]));
const version = (t?: ParsedTariff) => t!.versions[0]!;
/** Replaces text that must exist, so that a test cannot pass by accident. */
const change = (page: string, from: string, to: string) => {
  assert.ok(page.includes(from), `"${from}" is not in the fixture`);
  return page.replaceAll(from, to);
};

test("Ignitis ON: ranges by power of the station, blocking fee for DC only", () => {
  const page = html("ignitis");
  const t = parseIgnitis(page);
  assert.deepEqual(prices(t), { "ignitis-on-adhoc": [[0.28, 0.32], [0.33, 0.39], [0.4, 0.44]] });
  assert.deepEqual(version(t[0]).energy.map((e) => e.power_kw), [{ up_to: 44 }, { at_least: 45, below: 150 }, { at_least: 150 }]);
  assert.deepEqual(version(t[0]).blocking_fee, { status: "applies", rules: [
    { current: "DC", per_minute: 0.1, after_minutes: 20, after_charging: true, max: null },
  ] });
  assert.throws(() => parseIgnitis(change(page, "0,33-0,39", "0,33-0,39-0,45")), /price range/);
  assert.throws(() => parseIgnitis(change(page, "45 - 149 kW", "45 - 99 kW")), /prices/);
  assert.throws(() => parseIgnitis(change(page, "ar PVN", "bez PVN")), /VAT/);
  assert.throws(() => parseIgnitis(change(page, "netiek piemērota AC", "tiek piemērota AC")), /blocking fee/);
});

test("Eleport: prices of the tab for Latvia with more expensive stations", () => {
  const page = html("eleport");
  const t = parseEleport(page);
  assert.deepEqual(prices(t), { "eleport-app": [0.39, [0.46, 0.49]] });
  assert.deepEqual(version(t[0]).blocking_fee, { status: "possible", rules: [
    { per_minute: 0.05, after_minutes: 60, after_charging: true, max: null, time: { from: "09:00", to: "19:00" } },
  ] });
  assert.throws(() => parseEleport(change(page, "Latvija", "Lietuva")), /tab for Latvia/);
  assert.throws(() => parseEleport(change(page, "DC+ (virs 50 kW)", "AC")), /stations with other prices/);
  assert.throws(() => parseEleport(change(page, "09:00–19:00", "Darba dienās")), /blocking fee/);
});

test("Elektrum Drive: ranges over the stations and postpaid discount", () => {
  const page = html("elektrum-drive");
  const t = parseElektrum(page, today);
  assert.deepEqual(prices(t), {
    "elektrum-app": [[0.4, 0.44], [0.4, 0.55], [0.44, 0.66]],
    "elektrum-postpaid": [[0.38, 0.42], [0.38, 0.52], [0.42, 0.63]],
  });
  assert.match(version(t[0]).notes!, /At most stations: AC 0,40, DC 0,44, from 150 kW 0,51 €\/kWh\..*Source: Cenotava\.lv/);
  assert.equal(version(t[0]).source.method, "third_party");
  assert.throws(() => parseElektrum(page, "2027-01-14"), NeedsReview);
  assert.throws(() => parseElektrum(change(page, "0,40–0,44", "Cena nav publicēta"), today), /AC|price missing/);
  assert.throws(() => parseElektrum(change(page, "−5%", "−5 centi"), today), /discount/);
});

test("Enefit: day and night prices, discount for electricity customers", () => {
  const page = html("enefit");
  const t = parseEnefit(page, today);
  assert.deepEqual(prices(t), {
    "enefit-app": [0.39, 0.36, 0.39, 0.36, 0.47, 0.43],
    "enefit-energy-customer": [0.35, 0.32, 0.35, 0.32, 0.42, 0.39],
  });
  assert.deepEqual(version(t[0]).energy.slice(4), [
    { price: 0.47, precision: "from", current: "DC", power_kw: { at_least: 150 }, time: { from: "08:00", to: "21:00" } },
    { price: 0.43, precision: "from", current: "DC", power_kw: { at_least: 150 }, time: { from: "21:00", to: "08:00" } },
  ]);
  assert.equal(t[1]!.eligibility?.type, "energy_contract");
  assert.match(version(t[0]).notes!, /At least 0,50 € per session/);
  assert.throws(() => parseEnefit(change(page, "0,43–0,47", "0,47"), today), /night and day price/);
  assert.throws(() => parseEnefit(change(page, "Nakts cena 21:00", "Nakts cena 22:00"), today), /do not add up/);
  assert.throws(() => parseEnefit(change(page, "€/kWh", "€/min"), today), /Enefit/);
});

test("Virši: DC only, no price for AC", () => {
  const page = html("virsi");
  const t = parseVirsi(page, today);
  assert.deepEqual(prices(t), { "virsi-app": [0.34, [0.38, 0.42]] });
  assert.match(version(t[0]).notes!, /No price for AC/);
  assert.throws(() => parseVirsi(change(page, "0,38–0,42", "lietotnē"), today), /Lieljaudas/);
  assert.throws(() => parseVirsi(change(page, "Virši: elektroauto", "Viada: elektroauto"), today), /Virši: prices/);
});
