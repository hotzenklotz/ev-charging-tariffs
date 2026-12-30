import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAutoliitto, parseFaast } from "../src/providers/fi/faast.ts";
import { parseNeste, parseSt1 } from "../src/providers/fi/fuel.ts";
import { parseKLataus } from "../src/providers/fi/k-lataus.ts";
import { abc, parseLataushinta } from "../src/providers/fi/lataushinta.ts";
import { parseRecharge } from "../src/providers/fi/recharge.ts";
import { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const today = "2026-12-30";
const html = (name: string) => readFileSync(new URL(`./fixtures/fi/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) =>
  Object.fromEntries(ts.map((t) => [ParsedTariff.parse(t).id, t.versions[0]!.energy.map((e) => e.price_max ? [e.price, e.price_max] : e.price)]));
const fees = (t: ParsedTariff) => t.versions[0]!.blocking_fee;

test("K-Lataus: day and night prices, not those of the partner network", () => {
  const page = html("k-lataus");
  const t = parseKLataus(page);
  assert.deepEqual(prices(t), { "k-lataus-app": [0.24, 0.2, 0.35, 0.3], "k-lataus-adhoc": [0.34, 0.45] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => [e.current, e.time?.from]), [["AC", "07:00"], ["AC", "20:00"], ["DC", "07:00"], ["DC", "20:00"]]);
  assert.deepEqual(fees(t[0]!), { status: "applies", rules: [
    { current: "AC", per_minute: 0.02, after_minutes: 120, max: null, time: { from: "07:00", to: "20:00" } },
    { current: "DC", per_minute: 0.2, after_minutes: 60, max: null },
  ] });
  assert.partialDeepStrictEqual(fees(t[1]!), { rules: [{ current: "AC", per_minute: 0.02 }, { current: "DC", per_minute: 0.2 }] });
  assert.throws(() => parseKLataus(page.replace("20.00–7.00", "21.00–7.00")), /registered prices/);
  assert.throws(() => parseKLataus(page.replace("0,45 €/kWh", "alk. 0,45 €/kWh")), /without registration/);
  assert.throws(() => parseKLataus(page.replace("+0,20 €/min", "+0,10 €/min")), /blocking fee/);
});

test("Recharge: prices and subscription", () => {
  const page = html("recharge");
  const t = parseRecharge(page);
  assert.deepEqual(prices(t), { "recharge-adhoc": [0.29, 0.39, 0.39], "recharge-move": [0.33, 0.33] });
  assert.deepEqual(t[1]!.versions[0]!.base_fee, { amount: 4.99, per: "month" });
  assert.throws(() => parseRecharge(page.replace("(enintään 50 kW)", "(enintään 100 kW)")), /prices not found/);
  assert.throws(() => parseRecharge(page.replace("4,99 €", "5,99 €")), /base fees/);
});

test("St1: range over all stations", () => {
  const [page, info] = [html("st1"), html("st1-info")];
  const t = parseSt1(page, info);
  assert.deepEqual(prices(t), { "st1-adhoc": [[0.27, 0.35]] });
  assert.deepEqual(fees(t[0]!), { status: "none" });
  assert.match(t[0]!.versions[0]!.notes!, /42 stations/);
  assert.throws(() => parseSt1(page.replace("Hinta 0,34 € / kWh", "Hinta tulossa"), info), /41 prices for 42 stations/);
  assert.throws(() => parseSt1(page.replace("0,34 € / kWh", "0,34 € / min"), info), /41 prices for 42 stations/);
  assert.throws(() => parseSt1(page, info.replace("eikä aloitusmaksua", "sekä aloitusmaksuun")), /note on fees/);
});

test("Neste: usual range", () => {
  const page = html("neste");
  const t = parseNeste(page);
  assert.deepEqual(prices(t), { "neste-adhoc": [[0.31, 0.39]] });
  assert.match(t[0]!.versions[0]!.notes!, /Selected stations cost 0\.31 €\/kWh from 19:00 to 07:00/);
  assert.throws(() => parseNeste(page.replace("sis. alv", "alv 0")), /price range/);
  assert.throws(() => parseNeste(page.replace("0,31 €/kWh", "0,25 €/kWh")), /below the range/);
});

test("Faast: normal, customer and Autoliitto prices", () => {
  const page = html("faast");
  const t = parseFaast(page);
  assert.deepEqual(prices(t), { "faast-adhoc": [0.2, 0.39], "faast-registered": [0.15, 0.33], "faast-autoliitto": [0.29] });
  assert.equal(t[2]!.eligibility!.type, "membership");
  assert.throws(() => parseFaast(page.replace("kaikilla Faastin", "useimmilla Faastin")), /DC price/);
  assert.throws(() => parseFaast(page.replace("10 snt/kWh", "10 %")), /discount/);
});

test("Autoliitto: card, normal and member price", () => {
  const page = html("autoliitto");
  const t = parseAutoliitto(page);
  assert.deepEqual(prices(t), { "autoliitto-adhoc": [0.46], "autoliitto-registered": [0.34, 0.39], "autoliitto-member": [0.24, 0.29] });
  assert.partialDeepStrictEqual(fees(t[0]!), { rules: [{ per_minute: 0.26, after_minutes: 60 }] });
  assert.partialDeepStrictEqual(fees(t[2]!), { rules: [{ per_minute: 0.0033, after_minutes: 90 }, { per_minute: 0.2, after_minutes: 60 }] }); // AC fee is per hour
  assert.throws(() => parseAutoliitto(page.replace("snt/tunti", "snt/minuutti")), /prices not found/);
  assert.throws(() => parseAutoliitto(page.replace("46 snt/kWh", "46 snt/min")), /card price/);
});

test("lataushinta.fi: range by day and night", async () => {
  const [ac, dc] = [html("lataushinta-ac"), html("lataushinta-dc")];
  const range = (slug: string, current: "AC" | "DC") => {
    const { energy: e, typical } = parseLataushinta(current === "AC" ? ac : dc, slug, current, today);
    return [e.price, e.price_max, typical];
  };
  assert.deepEqual(range("abc", "DC"), [0.27, 0.39, 0.35]); // 0.29 by day
  assert.deepEqual(range("abc", "AC"), [0.19, 0.26, 0.24]);
  assert.deepEqual(range("lidl", "DC"), [0.263, 0.314, 0.314]);
  assert.deepEqual(range("lidl", "AC"), [0.263, 0.314, 0.263]);
  assert.deepEqual(range("plugit", "DC"), [0.1, 0.42, 0.38]);
  assert.deepEqual(range("plugit", "AC"), [0.08, 0.5, 0.25]);
  assert.deepEqual(range("tesla", "DC"), [0.276, 0.615, 0.464]);

  assert.throws(() => range("helen", "DC"), /range not found/); // same price everywhere
  assert.throws(() => range("tesla", "AC"), /not found/);
  assert.throws(() => parseLataushinta(ac, "abc", "DC", today), /title/);
  assert.throws(() => parseLataushinta(dc, "abc", "DC", "2027-01-14"), NeedsReview);
  assert.throws(() => parseLataushinta(dc.replace("Hinnat sisältävät ALV:n", "Hinnat ilman ALV:tä"), "abc", "DC", today), /kind of price/);
  assert.throws(() => parseLataushinta(dc.replaceAll("€/kWh</span>", "€/h</span>"), "abc", "DC", today), /unit/);

  const t = await abc.load(async (url) => (url.endsWith("/tavallinen") ? ac : dc), today);
  assert.deepEqual(prices(t), { "abc-adhoc": [[0.19, 0.26], [0.27, 0.39]] });
  assert.equal(t[0]!.versions[0]!.source.method, "third_party");
  assert.match(t[0]!.versions[0]!.notes!, /CC BY 4\.0/);
});
