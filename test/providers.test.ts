import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAral } from "../src/providers/aral.ts";
import { parseEnbw, type Reviewed } from "../src/providers/enbw.ts";
import { parseEwe } from "../src/providers/ewe.ts";
import { parseIonity } from "../src/providers/ionity.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview, parseAmount } from "../src/util.ts";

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

test("parseAmount rejects ambiguous input", () => {
  assert.equal(parseAmount(" 0,54 €/kWh"), 0.54);
  assert.equal(parseAmount("€11.99"), 11.99);
  for (const bad of ["-", "0,54–0,89 €/kWh", "14,49 CZK/kWh"]) assert.throws(() => parseAmount(bad));
});
