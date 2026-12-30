import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAldiSued, scriptUrl } from "../src/providers/aldi-sued.ts";
import { parseAllego } from "../src/providers/allego.ts";
import { parseAral } from "../src/providers/aral.ts";
import { parseCitywatt } from "../src/providers/citywatt.ts";
import { parseElectra } from "../src/providers/electra.ts";
import { parseEnbw, type Reviewed } from "../src/providers/enbw.ts";
import { parseEon } from "../src/providers/eon.ts";
import { parseEwe } from "../src/providers/ewe.ts";
import { parseFastned } from "../src/providers/fastned.ts";
import { providers } from "../src/providers/index.ts";
import { parseIonity } from "../src/providers/ionity.ts";
import { parseKaufland } from "../src/providers/kaufland.ts";
import { parseLidl } from "../src/providers/lidl.ts";
import { parsePfalzwerke } from "../src/providers/pfalzwerke.ts";
import { parseShell } from "../src/providers/shell.ts";
import { parseTeag } from "../src/providers/teag.ts";
import { parseTesla } from "../src/providers/tesla.ts";
import { parseVattenfall } from "../src/providers/vattenfall.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { latestArticle, parseAdhocPrice } from "../src/sources/einfacheauto.ts";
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
  const parse = (page: string, adac = html("adac")) => parseEnbw(page, reviewed, adac, "2026-12-30");
  const t = parse(html("enbw"), "");
  assert.deepEqual(prices(t), {
    "enbw-s": [0.54], "enbw-m": [0.44], "enbw-l": [0.37],
    "enbw-customer-s": [0.48], "enbw-customer-m": [0.39], "enbw-customer-l": [0.33],
  });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.blocking_fee, { per_minute: 0.1, after_minutes: 240, max: 12 });
  assert.throws(() => parse(html("enbw").replace("Ladetarif_M.svg", "Ladetarif_M2.svg")), NeedsReview);
  assert.throws(() => parse(html("enbw").replace("Vorteils-Tarif-M-342", "Vorteils-Tarif-M-343")), NeedsReview);
  assert.throws(() => parse(html("enbw").replace("Höhe von 10 %", "Höhe von 5 %")), NeedsReview);
  // New tiles and ADAC already lists different prices
  const changed = html("enbw").replace("Ladetarif_M.svg", "Ladetarif_M2.svg");
  const u = parse(changed, html("adac").replaceAll("EnBW: 0,44 €/kWh", "EnBW: 0,42 €/kWh").replaceAll("Vorteilstarif: 0,39", "Vorteilstarif: 0,37"));
  assert.partialDeepStrictEqual(prices(u), { "enbw-s": [0.54], "enbw-m": [0.42], "enbw-customer-m": [0.37], "enbw-l": [0.37] });
  assert.partialDeepStrictEqual(u[1]!.versions[0]!, { valid_from: null, base_fee: { amount: 5.99 }, source: { method: "third_party" } });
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

test("Shell: own stations only, transaction fee only for Basic", () => {
  const json = readFileSync(new URL("./fixtures/shell.json", import.meta.url), "utf8");
  const t = parseShell(json);
  assert.deepEqual(prices(t), { "shell-basic": [0.52, 0.52], "shell-e-deal": [0.39, 0.39], "shell-adhoc": [] });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!, {
    base_fee: null, session_fee: 0.35, blocking_fee: { status: "possible", per_minute: 0.15, after_minutes: 60, max: null },
  });
  assert.equal(t[0]!.versions[0]!.energy[1]!.price_max, 0.62);
  assert.equal(t[1]!.versions[0]!.energy[1]!.price_max, 0.47);
  assert.deepEqual(t[1]!.versions[0]!.base_fee, { amount: 5.99, per: "month" });
  assert.equal(t[1]!.versions[0]!.session_fee, undefined);
  assert.throws(() => parseShell("{}"), /Shell/);
});

test("ALDI SÜD: prices from the script", () => {
  assert.equal(scriptUrl('<script src="main-CX32SJ2X.js" type="module">'), "https://www.e-ladestation.aldi-sued.de/main-CX32SJ2X.js");
  const js = readFileSync(new URL("./fixtures/aldi-sued.js", import.meta.url), "utf8");
  assert.deepEqual(prices(parseAldiSued(js)), { "aldi-sued": [0.29, 0.44, 0.47] });
  assert.throws(() => parseAldiSued(js.replace("44 Cent", "ab 44 Cent")), /not found/);
});

test("TEAG: all posts must state the same price", () => {
  assert.deepEqual(prices(parseTeag(html("teag"))), { teag: [0.49] });
  assert.throws(() => parseTeag(html("teag").replace("49 Cent", "45 Cent")), /45 Cent, 49 Cent|49 Cent, 45 Cent/);
  assert.throws(() => parseTeag(""), /none/);
});

test("ADAC: E.ON and Tesla, announcements and outdated data", () => {
  const t = parseEon(html("adac"), "2026-12-30");
  assert.deepEqual(prices(t), { "eon-more": [0.5, 0.55], "eon-light": [] });
  assert.deepEqual(t[0]!.versions[0]!.base_fee, { amount: 4.99, per: "month" });
  assert.equal(parseTesla(html("adac"), "2026-12-30").versions[0]!.base_fee!.amount, 11.99);
  const announced = html("adac").replace("E.ON: 0,50 €/kWh", "E.ON: 0,50 €/kWh (ab 1.1.2027: 0,45 €/kWh)");
  assert.deepEqual(prices(parseEon(announced, "2026-12-30"))["eon-more"], [0.5, 0.55]);
  assert.throws(() => parseEon(announced, "2027-01-01")); // 0.50 is outdated by then
  assert.throws(() => parseEon(html("adac"), "2027-02-14"), NeedsReview);
});

test("einfacheauto: latest article and ad hoc ranges", () => {
  const latest = (today: string) => latestArticle(html("einfacheauto-blog"), today);
  assert.equal(latest("2026-12-30"), "https://einfacheauto.de/blog/e-auto-ladetarife-im-dezember-2026");
  assert.throws(() => latest("2027-02-20"), NeedsReview);
  assert.equal(latestArticle('"/blog/e-auto-ladetarife-im-maerz-2027"', "2027-03-02"), "https://einfacheauto.de/blog/e-auto-ladetarife-im-maerz-2027");
  const price = (label: string) => parseAdhocPrice(html("einfacheauto"), label);
  assert.deepEqual(price("MER"), { price: 0.49, price_max: 0.66, precision: "range" });
  assert.deepEqual(price("TotalEnergies"), { price: 0.33, price_max: 1.01, precision: "range" });
  assert.deepEqual(price("E.ON Drive"), { price: 0.58, price_max: 0.65, precision: "range" });
  assert.throws(() => price("Unknown"), /Unknown/);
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
