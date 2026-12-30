import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMol, parseOmv, parsePetrom, parseRompetrol } from "../src/providers/ro/fuel.ts";
import { parseEldrive, parseEon, parseEvconnect, parseEvspots, parseSibiu } from "../src/providers/ro/networks.ts";
import type { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/ro/${name}.html`, import.meta.url), "utf8");
/** Single prices as a number, ranges as [low, high] */
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) =>
  [t.id, t.versions[0]!.energy.map((e) => e.price_max === undefined ? e.price : [e.price, e.price_max])]));
const fees = (ts: ParsedTariff[]) => ts.map((t) => t.versions[0]!.base_fee?.amount ?? null);
const notes = (t: ParsedTariff | undefined) => t!.versions[0]!.notes!;
/** Like String.replace, but fails if there is nothing to replace, so that a test cannot pass for the wrong reason. */
const change = (html: string, from: string, to: string) => {
  assert.ok(html.includes(from), `"${from}" is not in the excerpt`);
  return html.replace(from, to);
};

test("OMV: range over the three charging speeds, fee for long sessions", () => {
  const html = file("omv");
  const t = parseOmv(html);
  assert.deepEqual(prices(t), { "omv-premium-plus": [[2.09, 2.59]], "omv-premium": [[2.14, 2.79]], "omv-adhoc": [[2.19, 2.99]] });
  assert.deepEqual(fees(t), [11.98, null, null]);
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "possible", rules: [{ per_minute: 0.35, after_minutes: 120, max: null }] });
  assert.match(notes(t[1]), /2\.79 \/ 2\.49 \/ 2\.14 lei.* states 2\.19 instead of 2\.14 lei/);
  assert.doesNotMatch(notes(t[0]), /instead/);
  assert.throws(() => parseOmv(change(html, "2,49 lei/kWh</li>", "2,49 lei/min</li>")), /price blocks/);
  assert.throws(() => parseOmv(change(html, "Abonament de 11,98", "Abonament de 12,98")), /subscription fees/);
  assert.throws(() => parseOmv(html.replaceAll("-nc-rcare-rapid-", "-nc-rcare-lent-")), /sections/);
  assert.throws(() => parseOmv(html.replaceAll("120 de minute", "2 ore")), /fee/);
});

test("Petrom: same plans as OMV, but other prices", () => {
  const html = file("petrom");
  const t = parsePetrom(html);
  assert.deepEqual(prices(t), { "petrom-premium-plus": [[2.06, 2.54]], "petrom-premium": [[2.11, 2.74]], "petrom-adhoc": [[2.16, 2.94]] });
  assert.deepEqual(fees(t), [11.98, null, null]);
  assert.match(notes(t[1]), /2\.49 instead of 2\.44/);
  assert.throws(() => parsePetrom(html.replaceAll("includ TVA", "nu includ TVA")), /VAT/);
  assert.throws(() => parsePetrom(change(html, "BASIC - Planul", "START - Planul")), /price blocks/);
});

test("MOL: prices per power class with and without registration", () => {
  const html = file("mol");
  assert.deepEqual(prices(parseMol(html)), { "mol-registered": [1.7, 2.3, 2.85], "mol-adhoc": [2, 2.4, 2.95] });
  assert.throws(() => parseMol(change(html, "99KW", "49KW")), /columns/);
  assert.throws(() => parseMol(html.replaceAll("unitate", "minut")), /ÎNREGISTRAT/);
});

test("Rompetrol: prices from the script, range between motorways and other places", () => {
  const html = file("rompetrol");
  const t = parseRompetrol(html);
  assert.deepEqual(prices(t), { "rompetrol-registered": [1.99, [2.49, 2.79]], "rompetrol-adhoc": [2.19, [2.69, 2.99]] });
  assert.match(notes(t[1]), /motorways \(up to 300 kW\): AC 2\.19, DC 2\.99 .* AC 2\.19, DC 2\.69/);
  assert.throws(() => parseRompetrol(change(html, "Până la 300kW DC", "Până la 400kW DC")), /not found/);
  assert.throws(() => parseRompetrol(change(html, "RON<span>/kWh", "RON<span>/min")), /unit/);
  assert.throws(() => parseRompetrol(change(html, 'price: "2.99"', "price: basePrice")), /cards/);
});

test("E.ON Drive: day and night prices, stops when a blocking fee is filled in", () => {
  const html = file("eon");
  const [t] = parseEon(html);
  assert.deepEqual(prices([t!]), { "eon-adhoc": [2.39, 1.69, 2.59, 1.79, 2.69, 1.89] });
  assert.deepEqual(t!.versions[0]!.energy[3], {
    price: 1.79, precision: "from", current: "DC", power_kw: { up_to: 100 }, time: { from: "20:00", to: "08:00" },
  });
  assert.throws(() => parseEon(change(html, "<span>0</span><span>Blocking Fee", "<span>0.5</span><span>Blocking Fee")), /curent alternativ/);
  assert.throws(() => parseEon(change(html, "(20-08)", "(22-08)")), /24 hours/);
});

test("Eldrive: standard price and subscriptions with their limit", () => {
  const [html, terms] = [file("eldrive"), file("eldrive-terms")];
  const t = parseEldrive(html, terms);
  assert.deepEqual(prices(t), { "eldrive-app": [2.55, 2.55], "eldrive-smart": [1.9, 1.9], "eldrive-pro": [1.75, 1.75] });
  assert.deepEqual(fees(t), [null, 29, 55]);
  assert.match(notes(t[1]), /up to 250 kWh/);
  assert.throws(() => parseEldrive(html.replaceAll("includ TVA", "nu includ TVA"), terms), /standard prices/);
  assert.throws(() => parseEldrive(html, terms.replaceAll("250", "nelimitat")), /limit/);
});

test("EVconnect: range between shopping centres and other places", () => {
  const html = file("evconnect");
  const t = parseEvconnect(html);
  assert.deepEqual(prices(t), { "evconnect-app": [[1.72, 1.92], [1.92, 2.36]] });
  assert.match(notes(t[0]), /At least 5 lei/);
  assert.throws(() => parseEvconnect(html.replaceAll("din centre comerciale", "partenere")), /prices/);
  assert.throws(() => parseEvconnect(change(html, "Tariful minim", "Tariful")), /minimum/);
});

test("EV Spots: prices per power class, table and text have to agree", () => {
  const html = file("evspots");
  assert.deepEqual(prices(parseEvspots(html)), { "evspots-app": [1.9, 2.59, 2.66, 2.92] });
  assert.throws(() => parseEvspots(change(html, "2,66", "2,76")), /different prices/);
  assert.throws(() => parseEvspots(change(html, "Up to 180", "Up to 150")), /prices/);
});

test("Sibiu: one price for AC and one for DC", () => {
  const html = file("sibiu");
  assert.deepEqual(prices(parseSibiu(html)), { "sibiu-adhoc": [2, 2.5] });
  assert.throws(() => parseSibiu(change(html, "2.5 lei/KWh (DC)", "2.5 lei/min (DC)")), /prices/);
});
