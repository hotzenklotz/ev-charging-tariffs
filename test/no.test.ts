import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mergeTariff } from "../src/merge.ts";
import { norwegianDate } from "../src/providers/no/common.ts";
import { parseCircleK, parseSt1 } from "../src/providers/no/fuel.ts";
import { parseEviny, parseKople, parseMer, parseRecharge } from "../src/providers/no/networks.ts";
import { parseIshavsveien, parseRagde, parseTrondheim } from "../src/providers/no/regional.ts";
import { priceAt } from "../src/resolve.ts";
import { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30
const today = "2026-12-30";
const html = (name: string) => readFileSync(new URL(`./fixtures/no/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [ParsedTariff.parse(t).id, t.versions[0]!.energy.map((e) => e.price)]));
/** Fails if the text to replace is missing, so that no test passes by accident. */
const swap = (page: string, from: string, to: string) => {
  assert.ok(page.includes(from), from);
  return page.replaceAll(from, to);
};

test("Recharge: prices and Move subscription", () => {
  const [p, plans] = [html("recharge"), html("recharge-plans")];
  const t = parseRecharge(p, plans);
  assert.deepEqual(prices(t), { "recharge-adhoc": [6.49, 7.49, 7.49], "recharge-flow": [6.49, 7.49, 7.49], "recharge-move": [5.39, 5.39] });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee), [null, null, { amount: 69, per: "month" }]);
  assert.throws(() => parseRecharge(p, swap(plans, "5,39", "5,59")), /contradict/);
  assert.throws(() => parseRecharge(p, swap(plans, "69,-", "79,-")), /contradict/);
  assert.throws(() => parseRecharge(swap(p, "150-400 kW", "200-400 kW"), plans), /Lynlader/);
});

test("Mer: one price for everyone", () => {
  const t = parseMer(html("mer"));
  assert.deepEqual(prices(t), { "mer-adhoc": [5.49, 6.99] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ below: 50 }, { at_least: 50 }]);
  assert.throws(() => parseMer(swap(html("mer"), "inkl. mva", "ekskl. mva")), /prices/);
  assert.throws(() => parseMer(swap(html("mer"), "samme pris", "høyere pris")), /drop-in/);
});

test("Kople: night price and own prices in Northern Norway", () => {
  const t = parseKople(html("kople"));
  assert.deepEqual(prices(t), {
    "kople-adhoc": [6.89, 7.89, 4.99, 5.49, 6.49, 4.99],
    "kople-app": [6.59, 7.59, 4.99, 5.19, 6.19, 4.99],
  });
  const app = mergeTariff(undefined, t[1]!, today);
  const price = (hour: string, kw: number, locationId?: string) => priceAt(app, {
    at: new Date(`2026-12-30T${hour}:30:00+01:00`), timezone: "Europe/Oslo", current: kw < 47 ? "AC" : "DC", kw, ...(locationId ? { locationId } : {}),
  })?.price;
  assert.deepEqual([price("05", 150), price("06", 150), price("05", 22)], [4.99, 7.59, 6.59]);
  assert.deepEqual([price("05", 150, "no4"), price("06", 150, "no4"), price("05", 22, "no4")], [4.99, 6.19, 5.19]);
  assert.throws(() => parseKople(swap(html("kople"), "fra 47 kW", "fra 50 kW")), /Standardpris/);
  assert.throws(() => parseKople(swap(html("kople"), "Nord-Norge pris", "Finnmark pris")), /Nord-Norge/);
});

test("Eviny: prices in Norway", () => {
  assert.deepEqual(prices(parseEviny(html("eviny"))), { "eviny-adhoc": [4.99, 7.29] });
  assert.throws(() => parseEviny(swap(html("eviny"), "kr/kWh", "kr/min")), /not found/);
});

test("Circle K: drop-in and extra, not the IONITY price", () => {
  assert.deepEqual(prices(parseCircleK(html("circlek"))), { "circlek-adhoc": [7.89], "circlek-extra": [7.59] });
  assert.throws(() => parseCircleK(swap(html("circlek"), "Drop-in:", "Drop-in fra:")), /not found/);
});

test("St1: app price", () => {
  const t = parseSt1(html("st1"));
  assert.deepEqual(prices(t), { "st1-app": [4.99] });
  assert.equal(t[0]!.kind, "registered");
  assert.throws(() => parseSt1(swap(html("st1"), "alle St1s ladestasjoner", "utvalgte ladestasjoner")), /not found/);
});

test("Ishavsveien: announced price for normal charging", () => {
  const page = html("ishavsveien");
  const [now, next] = parseIshavsveien(page, today)[0]!.versions;
  assert.deepEqual([now!.valid_from, now!.energy.map((e) => e.price)], [null, [4.25, 4.75]]);
  assert.deepEqual([next!.valid_from, next!.energy.map((e) => e.price)], ["2027-01-01", [4.25, 4.25, 4.75]]);
  // From then on it is the only one, even if the page still shows the date.
  assert.deepEqual(parseIshavsveien(page, "2027-01-01")[0]!.versions.map((v) => v.valid_from), ["2027-01-01"]);
  const later = parseIshavsveien(swap(page, "fra 1. jan. 2027", ""), "2027-03-01")[0]!.versions;
  assert.deepEqual(later.map((v) => [v.valid_from, v.energy.length]), [[null, 3]]);
  assert.throws(() => parseIshavsveien(swap(page, "fra 1. jan. 2027", "fra nyttår"), today), /not found/);
});

test("Ragde Charge: from prices per region", () => {
  const t = parseRagde(html("ragde"));
  assert.deepEqual(prices(t), { "ragde-adhoc": [4.49, 3.99, 7.49, 6.49] });
  assert.ok(t[0]!.versions[0]!.energy.every((e) => e.precision === "from" && e.location));
  assert.throws(() => parseRagde(swap(html("ragde"), "Destinasjonsladning", "Hjemmelading")), /not found/);
});

test("Trondheim: prices with effective date", () => {
  const t = parseTrondheim(html("trondheim"));
  assert.deepEqual(prices(t), { "trondheim-current": [3.5, 6.1] });
  assert.equal(t[0]!.versions[0]!.valid_from, "2026-09-16");
  assert.throws(() => parseTrondheim(swap(html("trondheim"), "pr. kWt", "pr. time")), /prices/);
  assert.throws(() => parseTrondheim(html("trondheim") + "Priser gjeldende fra 1. mars 2027: Lading"), /several/);
});

test("Norwegian dates", () => {
  assert.equal(norwegianDate("1. jan. 2027"), "2027-01-01");
  assert.equal(norwegianDate("16. september 2026"), "2026-09-16");
  assert.throws(() => norwegianDate("1. foo 2027"), /Cannot read date/);
});
