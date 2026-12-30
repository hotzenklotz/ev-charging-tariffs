import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAllego } from "../src/providers/allego.ts";
import { parseAral } from "../src/providers/aral.ts";
import { parseCitywatt } from "../src/providers/citywatt.ts";
import { parseElectra } from "../src/providers/electra.ts";
import { parseEnbw, type Reviewed } from "../src/providers/enbw.ts";
import { parseEwe } from "../src/providers/ewe.ts";
import { parseFastned } from "../src/providers/fastned.ts";
import { providers } from "../src/providers/index.ts";
import { parseIonity } from "../src/providers/ionity.ts";
import { parseKaufland } from "../src/providers/kaufland.ts";
import { parseLidl } from "../src/providers/lidl.ts";
import { manualProvider } from "../src/providers/manual.ts";
import { parsePfalzwerke } from "../src/providers/pfalzwerke.ts";
import { parseVattenfall } from "../src/providers/vattenfall.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview, parseAmount, parsePrice } from "../src/util.ts";

// Page excerpts from 2026-12-30
const html = (name: string) => readFileSync(new URL(`./fixtures/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[], version = 0) =>
  Object.fromEntries(ts.map((t) => [t.id, t.versions[version]!.energy.map((e) => e.price)]));

test("Aral: current and announced prices", () => {
  const t = parseAral(html("aral"));
  assert.deepEqual(t[0]!.versions.map((v) => v.valid_from), [null, "2027-01-01"]);
  assert.deepEqual(prices(t), {
    "aral-adhoc": [0.79, 0.69, 0.59], "aral-klassik": [0.62, 0.52, 0.47],
    "aral-extra": [0.54, 0.46, 0.41], "aral-adac": [0.55, 0.55, 0.55],
  });
  assert.deepEqual(prices(t, 1)["aral-extra"], [0.51, 0.43, 0.38]);
  assert.deepEqual(t[2]!.versions[0]!.base_fee, { amount: 2.99, per: "month" });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "none" }); // the fee on the page is for third-party stations
  assert.throws(() => parseAral(html("aral").replace("fällt keine Standzeitgebühr an", "fällt eine Standzeitgebühr an")), /blocking fee/);
  assert.throws(() => parseAral(html("aral").replace("ab 01.01.2027", "ab 1. Januar 2027")), /cannot read date/);
});

test("Ionity: German prices, annual discount only with a valid end date", () => {
  const t = parseIonity(html("ionity"), "2026-12-30");
  assert.deepEqual(prices(t), {
    "ionity-direct": [0.72], "ionity-app": [0.68], "ionity-motion-monthly": [0.51],
    "ionity-motion-annual": [0.53], "ionity-power-monthly": [0.41], "ionity-power-annual": [0.42],
  });
  assert.equal(t[5]!.versions[0]!.base_fee!.amount, 119.99);
  const promo = html("ionity").replace(/promotion-end-date="[^"]*"/, 'promotion-end-date="2027-01-10"');
  assert.equal(parseIonity(promo, "2026-12-30")[5]!.versions[0]!.base_fee!.amount, 99.99);
  assert.equal(parseIonity(promo, "2027-01-11")[5]!.versions[0]!.base_fee!.amount, 119.99);
});

test("EWE Go: own price, not the partner price", () => {
  assert.deepEqual(prices(parseEwe(html("ewe"))), { "ewe-go": [0.52] });
  assert.throws(() => parseEwe(html("ewe").replace("Keine monatliche Grundgebühr", "")), /statement/);
});

test("EnBW: customer discount, and changed tiles need review", () => {
  // Own values instead of manual/enbw-tiles.json, so that maintaining prices does not break tests.
  const src = (size: string) => html("enbw").match(new RegExp(`https://[^"?]*/Ladetarif_${size}[^"?]*`))![0];
  const reviewed: Reviewed = {
    valid_from: "2026-12-15",
    customer_tile_src: html("enbw").match(/https:\/\/[^"?]*Vorteils-Tarif[^"?]*/)![0],
    tiles: {
      S: { src: src("S"), price: 0.54, customer_price: 0.48, monthly_fee: 0 },
      M: { src: src("M"), price: 0.44, customer_price: 0.39, monthly_fee: 5.99 },
      L: { src: src("L"), price: 0.37, customer_price: 0.33, monthly_fee: 11.99 },
    },
  };
  const t = parseEnbw(html("enbw"), reviewed);
  assert.deepEqual(prices(t), {
    "enbw-s": [0.54], "enbw-m": [0.44], "enbw-l": [0.37],
    "enbw-customer-s": [0.48], "enbw-customer-m": [0.39], "enbw-customer-l": [0.33],
  });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.blocking_fee, { per_minute: 0.1, after_minutes: 240, max: 12 });
  assert.throws(() => parseEnbw(html("enbw").replace("Ladetarif_M.svg", "Ladetarif_M2.svg"), reviewed), NeedsReview);
  assert.throws(() => parseEnbw(html("enbw").replace("Vorteils-Tarif-M-342", "Vorteils-Tarif-M-343"), reviewed), NeedsReview);
  assert.throws(() => parseEnbw(html("enbw").replace("Höhe von 10 %", "Höhe von 5 %"), reviewed), NeedsReview);
});

test("Allego: German table only, with range and blocking fee", () => {
  const t = parseAllego(html("allego"), html("allego-fee"));
  assert.deepEqual(prices(t), {
    "allego-plus": [0.39, 0.39, 0.48], "allego-smart": [0.59, 0.59, 0.48], "allego-adhoc": [0.76, 0.66, 0.48],
  });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!, {
    base_fee: { amount: 9.99, per: "month" },
    blocking_fee: { status: "possible", per_minute: 0.25, after_minutes: 45, max: null },
  });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.energy[2]!, { precision: "range", price_max: 0.6 });
  assert.throws(() => parseAllego(html("allego").replaceAll("Deutschland", "Germany"), html("allego-fee")), /Germany/);
});

test("Pfalzwerke, Lidl, Citywatt, Vattenfall", () => {
  assert.deepEqual(prices(parsePfalzwerke(html("pfalzwerke"))), { "pfalzwerke-adhoc": [0.58, 0.79] });
  assert.deepEqual(prices(parseLidl(html("lidl"))), { "lidl-plus": [0.29, 0.44, 0.47] });
  assert.deepEqual(prices(parseCitywatt(html("citywatt"))), { "citywatt-app": [0.45, 0.59] });
  const v = parseVattenfall(html("vattenfall"));
  assert.deepEqual(prices(v), { "vattenfall-incharge": [0.47, 0.44] });
  assert.partialDeepStrictEqual(v[0]!.versions[0]!.energy[1]!, { precision: "range", price_max: 0.49 });
  for (const parse of [parsePfalzwerke, parseLidl, parseCitywatt, parseVattenfall]) assert.throws(() => parse("<p>Relaunch</p>"));
});

test("Kaufland: app, ad hoc and announced prices", () => {
  const t = parseKaufland(html("kaufland"));
  assert.deepEqual(prices(t), { "kaufland-app": [0.29, 0.44, 0.47], "kaufland-adhoc": [0.48, 0.55, 0.78] });
  assert.equal(t[0]!.versions[1]!.valid_from, "2027-01-01");
  assert.deepEqual(prices(t.slice(0, 1), 1), { "kaufland-app": [0.27, 0.42, 0.45] });
});

test("Fastned: German prices and base fee", () => {
  const t = parseFastned(html("fastned"));
  assert.deepEqual(prices(t), { "fastned-adhoc": [0.69], "fastned-gold": [0.49] });
  assert.deepEqual(t[1]!.versions[0]!.base_fee, { amount: 5.99, per: "month" });
  assert.match(t[1]!.versions[0]!.notes!, /31\. Januar 2027/);
});

test("Electra: German prices, subscriptions as a discount on the app price", () => {
  const json = (name: string) => readFileSync(new URL(`./fixtures/electra-${name}.json`, import.meta.url), "utf8");
  const t = parseElectra(json("price"), json("electra-plus"));
  assert.deepEqual(prices(t), {
    "electra-adhoc": [0.69], "electra-app": [0.54],
    "electra-essential-monthly": [0.44], "electra-essential-annual": [0.44],
    "electra-smart-monthly": [0.34], "electra-smart-annual": [0.34],
  });
  assert.deepEqual(t.slice(2).map((x) => x.versions[0]!.base_fee!.amount), [1.99, 19.99, 4.99, 49.99]);
  assert.throws(() => parseElectra(json("price"), json("electra-plus").replaceAll("Sparen Sie", "Nur")), /discount/);
  assert.throws(() => parseElectra(json("price").replaceAll('"pricePrefix": ""', '"pricePrefix": "Ab"'), json("electra-plus")), /prefix/);
});

test("manual providers ask for a review once their data is old", async () => {
  const p = manualProvider({
    id: "x", name: "X", url: "https://example.com", reason: "test", verified_on: "2026-12-30", review_after_days: 45, tariffs: [],
  });
  const load = (today: string) => p.load(async () => assert.fail("must not fetch"), today);
  assert.deepEqual(await load("2027-02-13"), []);
  await assert.rejects(load("2027-02-14"), NeedsReview);
});

test("provider ids are unique", () => {
  assert.equal(new Set(providers.map((p) => p.id)).size, providers.length);
});

test("parseAmount rejects ambiguous input", () => {
  assert.equal(parseAmount(" 0,54 €/kWh"), 0.54);
  assert.equal(parseAmount("€11.99"), 11.99);
  for (const bad of ["-", "0,54–0,89 €/kWh", "14,49 CZK/kWh", "0,44", "ab 0,44 €", "0,44 €/min", "-0.20€"]) assert.throws(() => parseAmount(bad), bad);
  assert.equal(parseAmount("0,29 Euro je kWh"), 0.29);
  assert.equal(parseAmount("58 Cent/kWh"), 0.58);
  assert.throws(() => parseAmount("58 Cent/kWh (€)"));
  assert.deepEqual(parsePrice("0,48 – 0,60 €/kWh"), { price: 0.48, price_max: 0.6, precision: "range" });
  assert.deepEqual(parsePrice("ab 0,44 €/kWh"), { price: 0.44, precision: "from" });
  for (const bad of ["0,48 – 0,60 – 0,70 €", "0,48 – 0,60 CHF/kWh", "0,50 – 0,70", "ab 0,44 €/min"]) assert.throws(() => parsePrice(bad), bad);
});
