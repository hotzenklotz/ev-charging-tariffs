import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEngieVianeo } from "../src/providers/fr/engie-vianeo.ts";
import { parseIziviaExpress, parseIziviaFast, parseIziviaGrandLyon } from "../src/providers/fr/izivia.ts";
import { parseLePlein } from "../src/providers/fr/le-plein.ts";
import { parseLidl } from "../src/providers/fr/lidl.ts";
import { parsePlugInn } from "../src/providers/fr/plug-inn.ts";
import { parseEborn, parseMetropolis, parseMobive, parseOuestCharge } from "../src/providers/fr/regional.ts";
import { parseTotalEnergies } from "../src/providers/fr/totalenergies.ts";
import type { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30
const html = (name: string) => readFileSync(new URL(`./fixtures/fr/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));
const first = (ts: ParsedTariff[], i = 0) => ts[i]!.versions[0]!;
/** Replaces text that must exist, so that a test cannot pass because nothing was changed. */
const swap = (text: string, from: string, to: string) => {
  assert.ok(text.includes(from), `"${from}" not in fixture`);
  return text.replaceAll(from, to);
};

test("TotalEnergies: ranges, idle fee and discount of the Zen option", () => {
  const [page, zen] = [html("totalenergies"), html("totalenergies-zen")];
  const t = parseTotalEnergies(page, zen);
  assert.deepEqual(first(t).energy, [
    { price: 0.52, price_max: 0.55, precision: "range", power_kw: { up_to: 50 } },
    { price: 0.62, price_max: 0.65, precision: "range", power_kw: { over: 50 } },
  ]);
  assert.deepEqual(first(t).blocking_fee, { status: "applies", rules: [{ per_minute: 0.5, after_minutes: 45, max: null }] });
  assert.deepEqual(first(t, 1).base_fee, { amount: 3.9, per: "month" });
  assert.partialDeepStrictEqual(first(t, 1).energy, [{ price: 0.52, price_max: 0.55 }, { price: 0.53, price_max: 0.55 }]);
  assert.throws(() => parseTotalEnergies(swap(page, "supérieur à 50 kW", "supérieur à 100 kW"), zen), /prices/);
  assert.throws(() => parseTotalEnergies(page, swap(zen, "au moins 50kW", "au moins 100kW")), /Zen/);
});

test("ENGIE Vianeo: only the prices for France", () => {
  const [page, max] = [html("engie-vianeo"), html("engie-vianeo-max")];
  const t = parseEngieVianeo(page, max);
  assert.deepEqual(prices(t), { "engie-vianeo-adhoc": [0.6], "engie-vianeo-app": [0.54], "engie-vianeo-max": [0.33] });
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[0]!.precision), ["from", "from", "exact"]);
  assert.deepEqual(first(t, 2).base_fee, { amount: 9.99, per: "month" });
  assert.throws(() => parseEngieVianeo(swap(page, "content-france", "content-fr"), max), /France/);
  assert.throws(() => parseEngieVianeo(swap(page, "0,33", "0,35"), max), /contradictory/);
});

test("Lidl: regular prices, the limited offer is only a note", () => {
  const [page, plus] = [html("lidl"), html("lidl-plus")];
  const t = parseLidl(page, plus);
  assert.deepEqual(prices(t), { "lidl-plus": [0.29, 0.39], "lidl-adhoc": [0.29, 0.39] });
  assert.match(first(t).notes!, /AC 0\.18 €, DC 0\.29 €/);
  assert.throws(() => parseLidl(swap(page, "0,39€ par kWh", "0,39€ par minute"), plus), /prices/);
  assert.throws(() => parseLidl(page, plus.replace(/𝙊𝙛𝙛𝙧𝙚[^.<]*/gu, "")), /offer/);
});

test("Le Plein: prices per speed, no idle fee", () => {
  const [page, help] = [html("le-plein"), html("le-plein-help")];
  const t = parseLePlein(page, help);
  assert.deepEqual(first(t).energy, [
    { price: 0.32, precision: "from", current: "AC", power_kw: { up_to: 22 } },
    { price: 0.42, precision: "from", current: "DC", power_kw: { up_to: 100 } },
    { price: 0.58, precision: "from", current: "DC", power_kw: { over: 100 } },
  ]);
  assert.deepEqual(first(t).blocking_fee, { status: "none" });
  assert.throws(() => parseLePlein(swap(page, "Rapide", "Fast"), help), /prices/);
  assert.throws(() => parseLePlein(page, swap(help, "aucun frais", "des frais")), /idle fees/);
});

test("Plug Inn: card and charge pass, weekday offer is not the price", () => {
  const [page, pass] = [html("plug-inn"), html("plug-inn-pass")];
  const t = parsePlugInn(page, pass);
  assert.deepEqual(prices(t), { "plug-inn-adhoc": [0.59], "plug-inn-basic": [0.46], "plug-inn-intense": [0.39] });
  assert.deepEqual(first(t, 2).base_fee, { amount: 5.99, per: "month" });
  assert.deepEqual(first(t).blocking_fee, { status: "applies", rules: [{ per_minute: 0.3, after_minutes: 60, max: null }] });
  assert.match(first(t).notes!, /weekdays/);
  assert.throws(() => parsePlugInn(swap(page, "sans abonnement", "avec abonnement"), pass), /prices/);
  assert.throws(() => parsePlugInn(page, swap(pass, "INTENSE", "PLUS")), /base fee/);
});

test("Izivia Fast and Express: ranges from the key figures", () => {
  const [fast, express] = [html("izivia-fast"), html("izivia-express")];
  assert.deepEqual(first(parseIziviaFast(fast)).energy, [{ price: 0.3, price_max: 0.35, precision: "range", current: "DC" }]);
  assert.deepEqual(first(parseIziviaExpress(express)).energy, [{ price: 0.4, price_max: 0.55, precision: "range", current: "DC" }]);
  assert.throws(() => parseIziviaFast(swap(fast, "Le prix du kWh", "Le prix")), /not found/);
  assert.throws(() => parseIziviaExpress(swap(express, "0,40-0,55€", "0,40-0,60€")), /contradictory/);
});

test("Izivia Grand Lyon: fast charging by plan", () => {
  const page = html("izivia-grand-lyon");
  const t = parseIziviaGrandLyon(page);
  assert.deepEqual(prices(t), {
    "izivia-grand-lyon-adhoc": [0.45, 0.55], "izivia-grand-lyon-standard": [0.4, 0.5], "izivia-grand-lyon-frequence": [0.3, 0.4],
  });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [undefined, 5, 20]);
  assert.partialDeepStrictEqual(first(t).blocking_fee, { rules: [{ per_minute: 0.2, after_minutes: 45 }, { per_minute: 0.2, after_minutes: 45 }] });
  assert.throws(() => parseIziviaGrandLyon(page.replace("0,55€", "0,60€")), /day and night/);
});

test("eborn: prices by power, fee after charging", () => {
  const page = html("eborn");
  const t = parseEborn(page);
  assert.deepEqual(prices(t), { "eborn-adhoc": [0.433, 0.573, 0.65], "eborn-a-la-carte": [0.31, 0.433, 0.588] });
  assert.deepEqual(first(t, 1).base_fee, { amount: 14, per: "year" });
  const fee = first(t).blocking_fee;
  assert.deepEqual("rules" in fee && fee.rules.map((r) => [r.per_minute, r.after_minutes, r.after_charging]), [[0.075, 30, true], [0.12, 30, true], [0.12, 30, true]]);
  assert.throws(() => parseEborn(swap(page, "Entre 25 et 60kW", "Entre 25 et 50kW")), /rapide/);
});

test("Métropolis: public prices and Express discount", () => {
  const page = html("metropolis");
  const t = parseMetropolis(page);
  assert.deepEqual(prices(t), { "metropolis-adhoc": [0.44, 0.53, 0.63], "metropolis-mensuel": [0.44, 0.53, 0.53] });
  assert.deepEqual(first(t, 1).base_fee, { amount: 9.9, per: "month" });
  const fee = first(t).blocking_fee;
  assert.ok("rules" in fee && fee.rules.length === 3 && fee.rules.every((r) => r.after_charging));
  assert.throws(() => parseMetropolis(swap(page, "au lieu de 0,63", "au lieu de 0,65")), /contradictory/);
});

test("Ouest Charge: range over the departments", () => {
  const page = html("ouest-charge");
  const t = parseOuestCharge(page);
  assert.deepEqual(first(t).energy, [
    { price: 0.35, price_max: 0.4, precision: "range", current: "AC", session_fee: 1 },
    { price: 0.45, price_max: 0.55, precision: "range", current: "DC", session_fee: 1 },
  ]);
  assert.throws(() => parseOuestCharge(page.replace("1€ pour", "2€ pour")), /surcharge/);
  assert.throws(() => parseOuestCharge(page.replace("Borne rapide", "Borne lente")), /price/);
});

test("MObiVE: prices and connection time fees by power, without department 64", () => {
  const page = html("mobive");
  const t = parseMobive(page);
  assert.deepEqual(prices(t), { "mobive-adhoc": [0.4, 0.4, 0.5, 0.55, 0.68], "mobive-subscriber": [0.35, 0.35, 0.4, 0.45, 0.57] });
  assert.equal(first(t).valid_from, "2025-05-05");
  assert.deepEqual(first(t, 1).base_fee, { amount: 18, per: "year" });
  const fee = first(t).blocking_fee;
  assert.ok(fee.status === "applies");
  assert.deepEqual(fee.rules.map((r) => [r.per_minute, r.after_minutes, r.time?.from]), [
    [0.1, 600, "07:00"], [0.1, 150, "07:00"], [0.12, 90, undefined], [0.12, 60, undefined], [0.12, 30, undefined],
  ]);
  assert.throws(() => parseMobive(swap(page, "7h/22h", "6h/22h")), /AC/);
});
