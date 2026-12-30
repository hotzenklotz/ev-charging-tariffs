import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEon } from "../src/providers/se/eon.ts";
import { parseEviny, parseMer, parseRecharge, parseVattenfall } from "../src/providers/se/networks.ts";
import { parseGoteborg, parseUppsala } from "../src/providers/se/parking.ts";
import { parseCircleK, parseLidl, parseOkq8, parseSt1 } from "../src/providers/se/retail.ts";
import { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const today = "2026-12-30";
const html = (name: string) => readFileSync(new URL(`./fixtures/se/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[], version = 0) =>
  Object.fromEntries(ts.map((t) => [ParsedTariff.parse(t).id, t.versions.at(version)!.energy.map((e) => e.price_max ? [e.price, e.price_max] : e.price)]));
const fees = (ts: ParsedTariff[], version = 0) => ts.map((t) => t.versions.at(version)!.base_fee?.amount);
/** Replaces text that must be there, otherwise the test would check nothing. */
const swap = (text: string, from: string, to: string) => {
  assert.ok(text.includes(from), from);
  return text.replaceAll(from, to);
};

test("Vattenfall: range at own stations, not that of partners", () => {
  const page = html("vattenfall");
  assert.match(page, /3–7,50 kr\/kWh/);
  assert.deepEqual(prices(parseVattenfall(page)), { "vattenfall-incharge": [[4.5, 5], [4, 7]] });
  assert.throws(() => parseVattenfall(swap(page, "ägs av InCharge", "ägs av partners")), /prices not found/);
  assert.throws(() => parseVattenfall(swap(page, "4–7 kr/kWh", "4–7 kr/min")), /prices not found/);
});

test("Recharge: prices by power, subscription for DC only", () => {
  const page = html("recharge");
  const t = parseRecharge(page);
  assert.deepEqual(prices(t), { "recharge-adhoc": [5.99, 6.49, 6.49], "recharge-move": [4.49, 4.49] });
  assert.deepEqual(fees(t), [undefined, 79]);
  assert.throws(() => parseRecharge(swap(page, "upp till 150 kW", "upp till 50 kW")), /prices not found/);
  assert.throws(() => parseRecharge(page.replace("79 kr", "89 kr")), /base fees/);
  assert.throws(() => parseRecharge(`${page}<p>Alla priser exkl. moms</p>`), /VAT/);
});

test("Mer: from prices by time of day, subscription as a discount", () => {
  const page = html("mer");
  const t = parseMer(page);
  assert.deepEqual(prices(t), { "mer-flexible": [3.4, 4.68, 4.68, 5.1, 5.1], "mer-energy": [2.72, 3.74, 3.74, 4.08, 4.08] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => `${e.time!.from}-${e.time!.to}`),
    ["22:00-07:00", "11:00-16:00", "20:00-22:00", "07:00-11:00", "16:00-20:00"]);
  assert.ok(t.every((x) => x.versions[0]!.energy.every((e) => e.precision === "from")));
  assert.deepEqual(fees(t), [undefined, 79]);
  assert.throws(() => parseMer(swap(page, "Låglast", "Mellanlast")), /prices not found/);
  assert.throws(() => parseMer(swap(page, "79 kr", "gratis")), /Mer Energy not found/);
});

test("Eviny: AC and DC", () => {
  assert.deepEqual(prices(parseEviny(html("eviny"))), { "eviny-adhoc": [4.59, 6.49] });
  assert.throws(() => parseEviny(swap(html("eviny"), "i Sverige", "i Norge")), /prices not found/);
});

test("Circle K: own chargers, not roaming", () => {
  const page = html("circlek");
  assert.match(page, /roaming/);
  const t = parseCircleK(page);
  assert.deepEqual(prices(t), { "circlek-app": [6.69], "circlek-adhoc": [6.69] });
  assert.deepEqual(t[0]!.versions[0]!.energy[0]!.power_kw, { at_least: 300, up_to: 400 });
  assert.throws(() => parseCircleK(swap(page, "Priser Circle K laddare Sverige", "Priser roaming")), /prices not found/);
});

test("OKQ8: prices by power and payment", () => {
  const page = html("okq8");
  const t = parseOkq8(page);
  assert.deepEqual(prices(t), { "okq8-app": [5.44, 5.69], "okq8-adhoc": [5.44, 5.69] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 50 }, { at_least: 150, up_to: 200 }]);
  assert.throws(() => parseOkq8(swap(page, "Registrerad användare", "Medlem")), /Registrerad/);
  assert.throws(() => parseOkq8(swap(page, "egna laddare", "partners laddare")), /scope/);
  const card = page.lastIndexOf("5,69");
  assert.throws(() => parseOkq8(`${page.slice(0, card)}5,99${page.slice(card + 4)}`), /bank card differs/);
});

test("St1: range over all stations", () => {
  const page = html("st1");
  assert.deepEqual(prices(parseSt1(page)), { "st1-adhoc": [[4.99, 5.84]] });
  assert.throws(() => parseSt1(page.replace("5,54 kr/kWh", "Se appen")), /price in "i Arvika/);
  assert.throws(() => parseSt1(page.slice(0, page.length / 4)), /only \d+ stations/);
});

test("Lidl: app and payment without it", () => {
  assert.deepEqual(prices(parseLidl(html("lidl"))), { "lidl-plus": [3.5, 4.6], "lidl-adhoc": [4, 5.8] });
  assert.throws(() => parseLidl(swap(html("lidl"), "Lidl App", "Lidl")), /prices not found/);
});

test("Municipal parking companies", () => {
  assert.deepEqual(prices(parseGoteborg(html("goteborg"))), { "parkering-goteborg-adhoc": [5] });
  assert.throws(() => parseGoteborg(swap(html("goteborg"), "5 kr/kWh", "5 kr/timme")), /price not found/);
  const t = parseUppsala(html("uppsala"));
  assert.deepEqual(prices(t), { "uppsala-parkering-app": [3.5, 4.9] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.time), [{ from: "22:00", to: "06:00" }, { from: "06:00", to: "22:00" }]);
  assert.throws(() => parseUppsala(swap(html("uppsala"), "nattetid", "helger")), /prices not found/);
});

test("E.ON: plans with the announced end of the introductory offer", () => {
  const page = html("laddpriser");
  const t = parseEon(page, today);
  assert.deepEqual(prices(t), { "eon-direct": [4.95, 5.59], "eon-member": [4.45, 5.03], "eon-plus": [4.39, 4.99], "eon-premium": [4.29, 4.79] });
  assert.deepEqual(prices(t, -1), { "eon-direct": [4.95, 5.59], "eon-member": [4.7, 5.31], "eon-plus": [4.39, 4.99], "eon-premium": [4.29, 4.79] });
  assert.deepEqual(fees(t), [undefined, undefined, 59, 129]);
  assert.deepEqual(fees(t, -1), [undefined, undefined, 109, 249]);
  assert.deepEqual(t.map((x) => x.versions.map((v) => v.valid_from)), [[null], [null, "2027-01-01"], [null, "2027-01-01"], [null, "2027-01-01"]]);
});

test("E.ON: outdated or changed comparison is rejected", () => {
  const page = html("laddpriser");
  assert.throws(() => parseEon(page, "2027-01-29"), NeedsReview);
  assert.throws(() => parseEon(swap(page, "Senast uppdaterad", "Skapad"), today), /date not found/);
  assert.throws(() => parseEon(swap(page, 'data-name="E.ON Drive Public Plus"', 'data-name="E.ON Plus"'), today), /plan "Plus"/);
  assert.throws(() => parseEon(swap(page, "därefter 109 kr/mån", "därefter dyrare"), today), /introductory offer of "Plus"/);
  assert.throws(() => parseEon(swap(page, "frånpriser", "riktpriser"), today), /"from" prices/);
});
