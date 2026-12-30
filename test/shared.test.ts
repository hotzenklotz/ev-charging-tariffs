import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { countryCodes } from "../src/country.ts";
import { parseAllego } from "../src/operators/allego.ts";
import { parseAtlanteGo } from "../src/operators/atlante.ts";
import { parseElectra } from "../src/operators/electra.ts";
import { parseFastned } from "../src/operators/fastned.ts";
import { parseIonity } from "../src/operators/ionity.ts";
import { powerdot } from "../src/operators/powerdot.ts";
import { tesla } from "../src/operators/tesla.ts";
import { providers } from "../src/providers/index.ts";
import { chargemyride } from "../src/providers/mt/manual.ts";
import { mergeTariff } from "../src/merge.ts";
import { priceAt } from "../src/resolve.ts";
import { assertPlausible, Dataset, type ParsedTariff } from "../src/schema.ts";
import { parseAmount, parsePrice } from "../src/util.ts";

// Excerpts from 2026-12-30 with all countries covered
const file = (name: string) => readFileSync(new URL(`./fixtures/operators/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));

test("IONITY: prices per country, annual discount only with a valid end date", () => {
  const html = file("ionity.html");
  const t = parseIonity(html, "de", "2026-12-30");
  assert.deepEqual(prices(t), {
    "ionity-direct": [0.72], "ionity-app": [0.68], "ionity-motion-monthly": [0.51],
    "ionity-motion-annual": [0.53], "ionity-power-monthly": [0.41], "ionity-power-annual": [0.42],
  });
  assert.equal(t[5]!.versions[0]!.base_fee!.amount, 119.99);
  const promo = html.replace(/promotion-end-date="[^"]*"/, 'promotion-end-date="2027-01-10"');
  assert.equal(parseIonity(promo, "de", "2026-12-30")[5]!.versions[0]!.base_fee!.amount, 99.99);
  assert.equal(parseIonity(promo, "de", "2027-01-11")[5]!.versions[0]!.base_fee!.amount, 119.99);
  const cz = parseIonity(html, "cz", "2026-12-30");
  assert.partialDeepStrictEqual(prices(cz), { "ionity-direct": [21], "ionity-app": [19.95], "ionity-motion-monthly": [15] });
  assert.equal(cz[5]!.versions[0]!.base_fee!.amount, 3050);
  assert.partialDeepStrictEqual(cz[0]!.versions[0]!.blocking_fee, { rules: [{ per_minute: 2.44, after_minutes: 60, max: 1219.5 }] });
  assert.throws(() => parseIonity(html, "lu", "2026-12-30"), /Luxemburg/);
  assert.partialDeepStrictEqual(prices(parseIonity(html, "gb", "2026-12-30")), { "ionity-direct": [0.83], "ionity-power-annual": [0.49] });
  const hu = parseIonity(html, "hu", "2026-12-30");
  assert.deepEqual(prices(hu)["ionity-direct"], [279]);
  assert.partialDeepStrictEqual(hu[0]!.versions[0]!.blocking_fee, { rules: [{ per_minute: 37, max: 18519 }] });
});

test("Allego: prices per country, with range and blocking fee", () => {
  const [html, fee] = [file("allego.html"), file("allego-fee.html")];
  const t = parseAllego(html, fee, "de");
  assert.deepEqual(prices(t), {
    "allego-plus": [0.39, 0.39, 0.48], "allego-smart": [0.59, 0.59, 0.48], "allego-adhoc": [0.76, 0.66, 0.48],
  });
  assert.deepEqual(t[0]!.versions[0]!.base_fee, { amount: 9.99, per: "month" });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, {
    status: "possible", rules: [{ current: "DC", per_minute: 0.246, after_minutes: 45, max: null }],
  });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.energy[2]!, { precision: "range", price_max: 0.6 });
  assert.throws(() => parseAllego(html.replaceAll("Deutschland", "Germany"), fee, "de"), /Deutschland/);
  const dk = parseAllego(html, fee, "dk");
  assert.deepEqual(prices(dk), { "allego-plus": [3, 3, 4], "allego-smart": [4, 4, 4], "allego-adhoc": [4.84, 4.84, 4] });
  assert.deepEqual(dk[0]!.versions[0]!.base_fee, { amount: 9.99, per: "month", currency: "EUR" });
  assert.partialDeepStrictEqual(dk[0]!.versions[0]!.blocking_fee, { rules: [{ per_minute: 1.925 }] });
  assert.deepEqual(prices(parseAllego(html, fee, "pl")), { "allego-plus": [2.4], "allego-smart": [3.2], "allego-adhoc": [3.39] });
  const fees = (["es", "gb", "no", "se"] as const).map((c) => parseAllego(html, fee, c)[0]!.versions[0]!.blocking_fee);
  assert.deepEqual(fees.map((f) => "rules" in f && f.rules[0]!.per_minute), [0.25, 0.2178, 1.738, 2.9375]); // Spain: general price
  const nl = parseAllego(html, fee, "nl")[0]!.versions[0]!.blocking_fee;
  assert.partialDeepStrictEqual(nl, { rules: [{}, { current: "AC", per_minute: 0.05, after_minutes: 300, time: { from: "07:00", to: "23:00" } }] });
  assert.throws(() => parseAllego(html, fee.replace("AC (NL)", "AC"), "nl"), /AC blocking fee/);
  assert.throws(() => parseAllego(html, fee.replace("Litauen, Spanien", "Litauen"), "es"), /blocking fee/);
});

test("Fastned: prices per country, app discount except in Germany", () => {
  const html = file("fastned.html");
  const t = parseFastned(html, "de");
  assert.deepEqual(prices(t), { "fastned-adhoc": [0.69], "fastned-gold": [0.49] });
  assert.deepEqual(t[1]!.versions[0]!.base_fee, { amount: 5.99, per: "month" });
  assert.match(t[1]!.versions[0]!.notes!, /31\. Januar 2027/);
  assert.deepEqual(prices(parseFastned(html, "nl")), { "fastned-adhoc": [0.77], "fastned-app": [0.69], "fastned-gold": [0.54] });
  const dk = parseFastned(html, "dk");
  assert.deepEqual(prices(dk), { "fastned-adhoc": [3.79], "fastned-app": [3.41], "fastned-gold": [2.65] });
  assert.equal(dk[2]!.versions[0]!.base_fee!.amount, 44.99);
  assert.deepEqual(prices(parseFastned(html, "gb")), { "fastned-adhoc": [0.79], "fastned-app": [0.71], "fastned-gold": [0.55] });
});

test("Electra: prices per country, subscriptions as a discount on the app price", () => {
  const [price, plus] = [file("electra-price.json"), file("electra-electra-plus.json")];
  const t = parseElectra(price, plus, "de");
  assert.deepEqual(prices(t), {
    "electra-adhoc": [0.69], "electra-app": [0.54],
    "electra-essential-monthly": [0.44], "electra-essential-annual": [0.44],
    "electra-smart-monthly": [0.34], "electra-smart-annual": [0.34],
  });
  assert.deepEqual(t.slice(2).map((x) => x.versions[0]!.base_fee!.amount), [1.99, 19.99, 4.99, 49.99]);
  assert.throws(() => parseElectra(price, plus.replaceAll("Sparen Sie", "Nur"), "de"), /discount/);
  assert.throws(() => parseElectra(price.replaceAll('"pricePrefix": ""', '"pricePrefix": "Ab"'), plus, "de"), /prefix/);
  const fr = parseElectra(price, plus, "fr");
  assert.partialDeepStrictEqual(fr[1]!.versions[0]!, { energy: [{ price: 0.39, price_max: 0.64, precision: "range" }] });
  assert.partialDeepStrictEqual(fr[4]!.versions[0]!, { energy: [{ price: 0.19, price_max: 0.44, precision: "range" }] });
  assert.deepEqual(prices(parseElectra(price, plus, "cz")), { "electra-adhoc": [16], "electra-app": [16] }); // no subscription
  assert.partialDeepStrictEqual(parseElectra(price, plus, "it")[1]!.versions[0]!, { energy: [{ price: 0.64, price_max: 0.79 }] });
  const es = parseElectra(price, plus, "es"); // the two pages contradict each other
  assert.equal(es[1]!.versions[0]!.notes, undefined);
  assert.match(es[2]!.versions[0]!.notes!, /states 0\.39-0\.59€/);
});

test("Atlante: AtlanteGo subscription for Italy, Spain and France", () => {
  const change = (html: string, from: string, to: string) => {
    assert.ok(html.includes(from), from);
    return html.replaceAll(from, to);
  };
  const itHtml = file("atlante-it.html");
  const it = parseAtlanteGo(itHtml, "it", "2026-12-30");
  assert.deepEqual(prices(it), { "atlante-go": [0.49] });
  assert.deepEqual(it[0]!.versions[0]!.base_fee, { amount: 9.99, per: "month" });
  assert.equal(it[0]!.versions[0]!.valid_from, null);
  assert.throws(() => parseAtlanteGo(change(itHtml, "0,49€/kWh", "0,52€/kWh"), "it", "2026-12-30"), /different prices/);
  assert.throws(() => parseAtlanteGo(change(itHtml, "9,99€ al mese", "9,99€ all'anno"), "it", "2026-12-30"), /AtlanteGo/);

  const frHtml = file("atlante-fr.html");
  const fr = parseAtlanteGo(frHtml, "fr", "2026-12-30");
  assert.deepEqual(prices(fr), { "atlante-go": [0.29] });
  assert.deepEqual(fr[0]!.versions[0]!.base_fee, { amount: 9.99, per: "month" });
  assert.equal(fr[0]!.versions[0]!.valid_from, null);
  assert.throws(() => parseAtlanteGo(change(frHtml, "0,29€/kWh", "0,35€/kWh"), "fr", "2026-12-30"), /different prices/);
  assert.throws(() => parseAtlanteGo(change(frHtml, "9,99 €/mois", "9,99 €/an"), "fr", "2026-12-30"), /AtlanteGo/);

  const esHtml = file("atlante-es.html");
  assert.deepEqual(parseAtlanteGo(esHtml, "es", "2026-12-30"), []);
  const es = parseAtlanteGo(esHtml, "es", "2027-01-01");
  assert.deepEqual(prices(es), { "atlante-go": [0.36] });
  assert.deepEqual(es[0]!.versions[0]!.base_fee, { amount: 9.99, per: "month" });
  assert.equal(es[0]!.versions[0]!.valid_from, "2027-01-01");
  assert.throws(() => parseAtlanteGo(change(esHtml, "0,36€/kWh", "0,34€/kWh"), "es", "2027-01-01"), /different prices/);
  assert.throws(() => parseAtlanteGo(change(esHtml, "9,99€/mes", "9,99€/año"), "es", "2027-01-01"), /AtlanteGo/);
});

test("Manual operators: Powerdot, Tesla, and Malta Charge My Ride time windows", async () => {
  const noop = async () => { throw new Error("manual providers must not fetch"); };
  for (const cc of ["fr", "es", "pt", "be", "pl", "se"] as const) {
    const t = await powerdot(cc).load(noop, "2026-12-30");
    assert.equal(t[0]!.versions[0]!.source.method, "manual");
  }
  for (const cc of ["at", "ch", "fr", "gb", "no", "se"] as const) {
    const t = await tesla(cc).load(noop, "2026-12-30");
    assert.deepEqual(t.map((x) => x.id), ["tesla-driver", "tesla-adhoc", "tesla-membership"]);
    assert.ok(t.every((x) => x.versions[0]!.source.method === "manual"));
  }
  const [mtParsed] = await chargemyride.load(noop, "2026-12-30");
  const mt = mergeTariff(undefined, mtParsed!, "2026-12-30");
  const at = (iso: string, current: "AC" | "DC", kw: number) =>
    priceAt(mt, { at: new Date(iso), timezone: "Europe/Malta", current, kw })?.price;
  // Wednesday 2026-12-30 (CET = UTC+1)
  assert.equal(at("2026-12-30T03:00:00+01:00", "AC", 22), 0.1698);
  assert.equal(at("2026-12-30T09:00:00+01:00", "AC", 22), 0.1885);
  assert.equal(at("2026-12-30T13:00:00+01:00", "AC", 22), 0.1698);
  assert.equal(at("2026-12-30T18:00:00+01:00", "DC", 50), 0.1985);
  // Sunday 2027-01-03: off-peak all day
  assert.equal(at("2027-01-03T18:00:00+01:00", "AC", 22), 0.1698);
  assert.equal(at("2027-01-03T18:00:00+01:00", "DC", 50), 0.1798);
});

test("datasets are valid, plausible and have unique ids", () => {
  for (const country of countryCodes) {
    assert.equal(new Set(providers[country].map((p) => p.id)).size, providers[country].length, country);
    const url = new URL(`../data/${country}.json`, import.meta.url);
    if (!existsSync(url)) continue;
    const { currency, tariffs } = Dataset.parse(JSON.parse(readFileSync(url, "utf8")));
    assert.equal(new Set(tariffs.map((t) => t.id)).size, tariffs.length, country);
    for (const t of tariffs) assertPlausible(t, currency);
  }
});

test("implausible amounts are rejected per currency", () => {
  const t = (price: number) => ({ id: "x", versions: [{
    base_fee: null, energy: [{ price, precision: "exact" as const }],
    blocking_fee: { status: "none" as const }, source: { url: "https://example.com", method: "scraped" as const },
  }] });
  assertPlausible(t(0.54), "EUR");
  assertPlausible(t(16), "CZK");
  assert.throws(() => assertPlausible(t(54), "EUR"), /implausible/);
  assert.throws(() => assertPlausible(t(0.54), "CZK"), /implausible/);
});

test("parseAmount rejects ambiguous input", () => {
  assert.equal(parseAmount(" 0,54 €/kWh"), 0.54);
  assert.equal(parseAmount("€11.99"), 11.99);
  for (const bad of ["-", "0,54–0,89 €/kWh", "14,49 CZK/kWh", "0,44", "ab 0,44 €", "0,44 €/min", "-0.20€"]) assert.throws(() => parseAmount(bad), bad);
  assert.equal(parseAmount("0,29 Euro je kWh"), 0.29);
  assert.equal(parseAmount("58 Cent/kWh"), 0.58);
  assert.throws(() => parseAmount("58 Cent/kWh (€)"));
  assert.equal(parseAmount("3,79 kr. pr. kWh", "DKK"), 3.79);
  assert.equal(parseAmount("1 219,50 CZK", "CZK"), 1219.5);
  assert.equal(parseAmount("DKK44,99", "DKK"), 44.99);
  assert.equal(parseAmount("83p/kWh", "GBP"), 0.83);
  assert.equal(parseAmount("2,79 lei/kWh", "RON"), 2.79);
  assert.equal(parseAmount("1.190 kr.", "ISK"), 1190);
  assert.equal(parseAmount("265.00 HUF/kWh", "HUF"), 265);
  assert.equal(parseAmount("1.095 PLN", "PLN"), 1.095);
  assert.throws(() => parseAmount("0,54 €", "CHF"));
  assert.deepEqual(parsePrice("0,48 – 0,60 €/kWh"), { price: 0.48, price_max: 0.6, precision: "range" });
  assert.deepEqual(parsePrice("ab 0,44 €/kWh"), { price: 0.44, precision: "from" });
  for (const bad of ["0,48 – 0,60 – 0,70 €", "0,48 – 0,60 CHF/kWh", "0,50 – 0,70", "ab 0,44 €/min"]) assert.throws(() => parsePrice(bad), bad);
});
