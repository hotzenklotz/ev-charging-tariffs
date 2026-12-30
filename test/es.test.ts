import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEndesa, parseZunder } from "../src/providers/es/app-prices.ts";
import { parseAcciona, parseEndolla, parseEranovum } from "../src/providers/es/networks.ts";
import { parseRepsol } from "../src/providers/es/repsol.ts";
import { parseWenea } from "../src/providers/es/wenea.ts";
import type { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/es/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));
const fees = (ts: ParsedTariff[]) => ts.map((t) => t.versions[0]!.base_fee);

test("Repsol: prices per speed, power from an article", () => {
  const [html, speeds] = [file("repsol"), file("repsol-speeds")];
  const [t] = parseRepsol(html, speeds);
  assert.deepEqual(t!.versions[0]!.energy, [
    { price: 0.36, precision: "exact", current: "AC", power_kw: { up_to: 22 } },
    { price: 0.48, precision: "from", current: "DC", power_kw: { at_least: 50, below: 150 } },
    { price: 0.62, precision: "exact", current: "DC", power_kw: { at_least: 150 } },
  ]);
  assert.throws(() => parseRepsol(html.replace("0,62", "0,56"), speeds), /contradictory/);
  assert.throws(() => parseRepsol(html, speeds.replace("al menos 50 kW", "al menos 43 kW")), /power of fast charging/);
  assert.throws(() => parseRepsol(html.replaceAll("Recarga normal", "Recarga lenta"), speeds), /prices not found/);
});

test("Wenea: prices with and without subscription", () => {
  const [html, plans] = [file("wenea"), file("wenea-plans")];
  const t = parseWenea(html, plans);
  const reduced = [0.29, 0.37, 0.44];
  assert.deepEqual(prices(t), {
    "wenea-adhoc": [0.39, 0.49, 0.59], "wenea-everyday-monthly": reduced, "wenea-everyday-annual": reduced,
    "wenea-mystation-monthly": reduced, "wenea-mystation-annual": reduced,
  });
  assert.deepEqual(fees(t), [
    null, { amount: 8.99, per: "month" }, { amount: 89.9, per: "year" }, { amount: 16.99, per: "month" }, { amount: 169.9, per: "year" },
  ]);
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 43 }, { below: 150 }, { at_least: 150 }]);
  assert.match(t[3]!.versions[0]!.notes!, /0\.25 €\/kWh/);
  assert.throws(() => parseWenea(html.replace("0,59", "0,65"), plans), /not found unambiguously/);
  assert.throws(() => parseWenea(html.replaceAll("0,59", "0,69"), plans), /does not match the discount/);
  assert.throws(() => parseWenea(html, plans.replace(/25(\s|&nbsp;)%/g, "20 %")), /does not match the discount/);
  assert.throws(() => parseWenea(html.replaceAll("hasta 149kW", "hasta 99kW"), plans), /149kW/);
});

test("ACCIONA: two power classes", () => {
  const [t] = parseAcciona(file("acciona"));
  assert.deepEqual(t!.versions[0]!.energy, [
    { price: 0.35, precision: "exact", power_kw: { up_to: 22 } },
    { price: 0.55, precision: "exact", power_kw: { over: 22 } },
  ]);
  assert.throws(() => parseAcciona(file("acciona").replace("IVA incluido", "sin IVA")), /prices not found/);
});

test("Eranovum: only Spain, time windows and idle fee", () => {
  const html = file("eranovum");
  const [t] = parseEranovum(html);
  const { energy, blocking_fee } = t!.versions[0]!;
  assert.deepEqual(energy.map((e) => [e.power_kw, e.time!.from, e.price]), [
    [{ up_to: 22 }, "09:00", 0.35], [{ up_to: 22 }, "16:00", 0.38],
    [{ at_least: 30, up_to: 30 }, "09:00", 0.4], [{ at_least: 30, up_to: 30 }, "16:00", 0.42],
    [{ at_least: 50, up_to: 90 }, "09:00", 0.43], [{ at_least: 50, up_to: 90 }, "16:00", 0.46],
    [{ at_least: 100, below: 150 }, "09:00", 0.46], [{ at_least: 100, below: 150 }, "16:00", 0.5],
    [{ at_least: 150 }, "09:00", 0.49], [{ at_least: 150 }, "16:00", 0.55],
  ]);
  assert.deepEqual(blocking_fee, { status: "applies", rules: [
    { current: "AC", per_minute: 0.12, after_minutes: 30, after_charging: true, max: null, time: { from: "08:00", to: "00:00" } },
    { current: "DC", per_minute: 0.25, after_minutes: 30, after_charging: true, max: null },
  ] });
  assert.throws(() => parseEranovum(html.replace("Bélgica", "Portugal")), /prices for Spain/);
  assert.throws(() => parseEranovum(html.replace("16:00 - 09:00", "17:00 - 09:00")), /time windows/);
  assert.throws(() => parseEranovum(html.replace("50 - 90 kW", "50 - 99 kW")), /50 - 90 kW/);
});

test("Endolla: one-off use and subscription, fee for overtime", () => {
  const html = file("endolla");
  const t = parseEndolla(html);
  assert.deepEqual(prices(t), { "endolla-one": [0.35, 0.4, 0.44, 0.49], "endolla-vehicles": [0.25, 0.3, 0.35, 0.41] });
  assert.deepEqual(fees(t), [null, { amount: 2.1, per: "month" }]);
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "applies", rules: [
    { power_kw: { over: 7.2, up_to: 22 }, per_minute: 0.5, after_minutes: 70, max: null },
    { power_kw: { at_least: 50, up_to: 160 }, per_minute: 0.5, after_minutes: 70, max: null },
    { power_kw: { over: 160 }, per_minute: 0.5, after_minutes: 40, max: null },
  ] });
  assert.throws(() => parseEndolla(html.replace("50kW a 160kW", "50kW a 100kW")), /columns/);
  assert.throws(() => parseEndolla(html.replace("IVA incluido", "")), /VAT/);
});

test("Endesa X Way and Zunder: only the subscription fee is public", () => {
  const e = parseEndesa(file("endesa")), z = parseZunder(file("zunder"));
  assert.deepEqual(prices([...e, ...z]), { "endesa-e-smart": [], "zunder-easy": [], "zunder-pro": [] });
  assert.deepEqual(fees([...e, ...z]).map((f) => f!.amount), [2.99, 1.99, 11.99]);
  assert.match(e[0]!.versions[0]!.notes!, /^20 % off/);
  assert.match(z[1]!.versions[0]!.notes!, /5 % of each payment/);
  assert.throws(() => parseEndesa(file("endesa").replace("Consulta los precios en la App", "0,35 €/kWh")), /without prices/);
  assert.throws(() => parseZunder(file("zunder").replaceAll("Precio reducido", "0,39 €")), /Easy/);
});
