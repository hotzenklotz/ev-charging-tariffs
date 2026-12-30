import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { icelandicDate, parseHsOrka, parseOn, parseOrkusalan } from "../src/providers/is/energy.ts";
import { atlantsoliaStations, parseAtlantsolia, parseInstavolt, parseOrkan } from "../src/providers/is/networks.ts";
import { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30
const html = (name: string) => readFileSync(new URL(`./fixtures/is/${name}.html`, import.meta.url), "utf8");
/** Like replaceAll, but fails if the text is not there. */
const change = (text: string, from: string, to: string) => {
  assert.ok(text.includes(from), `"${from}" not in fixture`);
  return text.replaceAll(from, to);
};
const prices = (ts: ParsedTariff[]) =>
  Object.fromEntries(ts.map((t) => [ParsedTariff.parse(t).id, t.versions[0]!.energy.map((e) => e.price_max ? [e.price, e.price_max] : e.price)]));

test("ON: list prices and prices for electricity customers", () => {
  const t = parseOn(html("on"));
  assert.deepEqual(prices(t), { "on-standard": [[33, 48], 69], "on-vildarkjor": [[27.06, 38.88], 55.2] });
  assert.deepEqual(t.map((x) => x.eligibility?.type), [undefined, "energy_contract"]);
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, {
    status: "applies", rules: [{ current: "AC", per_minute: 0.5, after_minutes: 0, max: null }],
  });
  assert.throws(() => parseOn(change(html("on"), "Orkugjald m.vsk.", "Orkugjald án vsk.")), /price table/);
  assert.throws(() => parseOn(change(html("on"), "69 kr/kWh", "69 kr/mín")), /prices/);
  assert.throws(() => parseOn(change(html("on"), "Ferðahleðsla AC", "Ferðahleðsla DC")), /prices/);
});

test("Orkusalan: prices by connector, valid from the published date", () => {
  const t = parseOrkusalan(html("orkusalan"));
  assert.deepEqual(prices(t), { "orkusalan-standard": [30, 59], "orkusalan-hledsluorka": [24, 47] });
  assert.deepEqual(t.map((x) => x.versions[0]!.valid_from), ["2026-05-01", "2026-05-01"]);
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 22 }, { at_least: 150, up_to: 225 }]);
  assert.match(t[0]!.versions[0]!.notes!, /CHAdeMO costs 44 kr/);
  assert.throws(() => parseOrkusalan(change(html("orkusalan"), "150–225kW", "50–225kW")), /prices/);
  assert.throws(() => parseOrkusalan(change(html("orkusalan"), "gildir frá", "gilti til")), /date/);
  assert.throws(() => icelandicDate("1. may 2026"), /Cannot read date/);
});

test("Orkan: lowest price and blocking fee", () => {
  const t = parseOrkan(html("orkan"));
  assert.deepEqual(prices(t), { "orkan-adhoc": [49] });
  assert.equal(t[0]!.versions[0]!.energy[0]!.precision, "from");
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, {
    status: "applies", rules: [{ current: "DC", per_minute: 49, after_minutes: 60, max: null }],
  });
  assert.throws(() => parseOrkan(change(html("orkan"), "á okkar lægsta verði", "á öllum stöðvum")), /lowest price/);
  assert.throws(() => parseOrkan(change(html("orkan"), "verði einnar kílóvattstundar", "verði tveggja kílóvattstunda")), /lowest price/);
});

test("InstaVolt: same price by card and in the app", () => {
  const t = parseInstavolt(html("instavolt"));
  assert.deepEqual(prices(t), { "instavolt-adhoc": [75], "instavolt-app": [75] });
  assert.throws(() => parseInstavolt(change(html("instavolt"), "N/A", "60 ISK per kWh")), /prices/); // off-peak rate
  assert.throws(() => parseInstavolt(change(html("instavolt"), "75 ISK", "75 GBP")), /prices/);
});

test("Atlantsolía: all stations must have the same price and fee", () => {
  const [list, page] = [html("atlantsolia"), html("atlantsolia-station")];
  assert.deepEqual(atlantsoliaStations(list).map((s) => s.url.split("/").at(-2)), ["akureyri-baldursnes", "egilsstadir", "kaplakriki", "mosfellsbaer", "selfoss"]);
  const pages = Array<string>(5).fill(page);
  const t = parseAtlantsolia(list, pages);
  assert.deepEqual(prices(t), { "atlantsolia-standard": [65] });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, {
    status: "applies", rules: [{ current: "DC", per_minute: 65, after_minutes: 60, max: null }],
  });
  assert.throws(() => parseAtlantsolia(change(list, "65 kr/kWh", "69 kr/kWh"), pages), /different prices/);
  assert.throws(() => parseAtlantsolia(list, [...pages.slice(1), change(page, "eftir 60 min", "eftir 45 min")]), /different prices/);
  assert.throws(() => parseAtlantsolia(list, pages.slice(1)), /different prices/);
  assert.throws(() => parseAtlantsolia(list, pages.map((p) => change(p, "CCS2", "Type2"))), /DC connectors/);
  assert.throws(() => atlantsoliaStations(change(list, "Rafmagn", "Metan")), /station table/);
});

test("HS Orka: from prices per kWh and minute", () => {
  const t = parseHsOrka(html("hsorka"));
  assert.deepEqual(prices(t), { "hsorka-e1": [33] });
  assert.equal(t[0]!.versions[0]!.energy[0]!.precision, "from");
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "applies", rules: [{ per_minute: 0.5, after_minutes: 0, max: null }] });
  assert.throws(() => parseHsOrka(change(html("hsorka"), "mínúta", "klukkustund")), /prices/);
});
