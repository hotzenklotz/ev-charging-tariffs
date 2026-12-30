import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseBudimex } from "../src/providers/pl/budimex.ts";
import { polishDate } from "../src/providers/pl/common.ts";
import { parseGreenway } from "../src/providers/pl/greenway.ts";
import { parseMoya } from "../src/providers/pl/moya.ts";
import { parseOrlen } from "../src/providers/pl/orlen.ts";
import { parsePolenergia } from "../src/providers/pl/polenergia.ts";
import { parseRegistry } from "../src/providers/pl/registry.ts";
import { parseEleport, parseEnefit, parseKauflandPl } from "../src/providers/pl/simple.ts";
import { parseTauron } from "../src/providers/pl/tauron.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const html = (name: string) => readFileSync(new URL(`./fixtures/pl/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[], version = 0) =>
  Object.fromEntries(ts.map((t) => [t.id, t.versions[version]!.energy.map((e) => e.price)]));

test("GreenWay: regular prices instead of the promotion, only for Poland", () => {
  const page = html("greenway");
  const t = parseGreenway(page);
  assert.deepEqual(prices(t), { "greenway-standard": [1.89, 2.99], "greenway-plus": [1.75, 2.4], "greenway-max": [1.6, 2.1] });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [undefined, 29.99, 79.99]);
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "applies", rules: [
    { current: "AC", per_minute: 0.4, after_minutes: 600, max: null, time: { from: "07:00", to: "21:00" } },
    { current: "DC", per_minute: 0.4, after_minutes: 60, max: null },
  ] });
  const regular = page.replace(/<span>Stara cena:<\/span>\s*<del>([^<]*)<\/del>\s*<span>Nowa cena:<\/span>\s*<ins>[^<]*<\/ins>/g, "$1");
  assert.notEqual(regular, page);
  assert.deepEqual(prices(parseGreenway(regular)), prices(t));
  assert.throws(() => parseGreenway(page.replace("1,89 PLN", "od 1,89 PLN")), /No unambiguous/);
  assert.throws(() => parseGreenway(page.replaceAll("Opłata miesięczna", "Opłata")), /Opłata miesięczna/);
});

test("Orlen: regular column, with and without promotion", () => {
  const page = html("orlen");
  const t = parseOrlen(page);
  assert.deepEqual(prices(t), { "orlen-standard": [1.95, 2.69] });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "applies", rules: [
    { current: "AC", per_minute: 0.4, after_minutes: 720, max: null },
    { current: "DC", per_minute: 0.4, after_minutes: 60, max: null },
  ] });
  const regular = page
    .replace(/<th>(?:(?!<\/th>)[^])*Cena w ramach promocji\*[^]*?<\/th>/g, "")
    .replace(/<td>(?:(?!<\/td>)[^])*Najniższa cena[^]*?<\/td>/g, "");
  assert.ok(!regular.includes("1,59"));
  assert.deepEqual(parseOrlen(regular), t);
  assert.throws(() => parseOrlen(page.replaceAll("Cena za ładowanie", "Cena")), /column/);
});

test("Registry: Lidl, ChargeEuropa and Tesla, only while up to date", () => {
  const parse = (page: string, today = "2026-12-30") => parseRegistry(page, today, "lidl", "Lidl", "https://example.com");
  const lidl = html("lidl");
  assert.deepEqual(prices(parse(lidl)), { "lidl-adhoc": [1.85, 2.4] });
  assert.equal(parse(lidl)[0]!.versions[0]!.source.method, "third_party");
  assert.throws(() => parse(lidl, "2027-01-20"), NeedsReview);
  assert.throws(() => parse(lidl.replace("zgłosił 28 grudnia 2026.", "zgłosił 4 grudnia 2024.")), /has not reported/);
  assert.throws(() => parse(lidl.replace("DC (50-149 kW) 2,40", "DC (50-149 kW) od 2,40")), /prices not found/);
  assert.deepEqual(prices(parseRegistry(html("chargeeuropa"), "2026-12-30", "chargeeuropa", "CHARGE POLSKA", "https://example.com")),
    { "chargeeuropa-adhoc": [1.75, 2.3] });
  const tesla = parseRegistry(html("tesla"), "2026-12-30", "tesla", "Tesla Poland", "https://example.com");
  assert.deepEqual(prices(tesla), { "tesla-adhoc": [2.4, 2.2] });
  assert.deepEqual(tesla[0]!.versions[0]!.energy.map((e) => [e.current, e.power_kw]), [
    ["AC", { up_to: 22 }], ["DC", { at_least: 150 }],
  ]);
});

test("Tauron: current season and the next one with its date", () => {
  const page = html("tauron");
  const winter = [1.89, 2.19, 0.79, 0.99, 0.59, 0.79], summer = [1.71, 2.11, 0.79, 0.99, 0.59, 0.79];
  const t = parseTauron(page, "2026-12-30");
  assert.deepEqual(t[0]!.versions.map((v) => v.valid_from), [null, "2027-04-01"]);
  assert.deepEqual([prices(t), prices(t, 1)], [{ "tauron-tanie-ladowanie": winter }, { "tauron-tanie-ladowanie": summer }]);
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.time), [
    undefined, undefined, ...[[1, 2, 3, 4, 5], [6, 7]].flatMap((days) => Array(2).fill({ from: "12:00", to: "14:00", days })),
  ]);
  assert.deepEqual(t[0]!.versions[1]!.energy[2]!.time, { from: "10:00", to: "16:00", days: [1, 2, 3, 4, 5] });
  assert.deepEqual(t[0]!.versions[0]!.base_fee, { amount: 79.99, per: "month" });
  assert.deepEqual(parseTauron(page, "2027-02-01")[0]!.versions[1]!.valid_from, "2027-04-01");
  const inSummer = parseTauron(page, "2027-04-01");
  assert.deepEqual(prices(inSummer), { "tauron-tanie-ladowanie": summer });
  assert.equal(inSummer[0]!.versions[1]!.valid_from, "2027-10-01");
  assert.throws(() => parseTauron(page.replace("październik-marzec", "listopad-marzec"), "2026-12-30"), /table/);
  assert.throws(() => parseTauron(page.replace("Stawka brutto", "Stawka netto"), "2026-12-30"), /header/);
});

test("Moya: ranges, surcharge at the terminal and packages", () => {
  const [page, packages] = [html("moya"), html("moya-packages")];
  const t = parseMoya(page, packages);
  assert.deepEqual(prices(t), {
    "moya-app": [1.99, 1.79, 1.99, 2.29, 2.49, 2.49], "moya-adhoc": [2.29, 2.09, 2.29, 2.59, 2.79, 2.79],
    "moya-start": [1.74, 1.54, 1.74, 2.04, 2.24, 2.24], "moya-turbo": [1.49, 1.29, 1.49, 1.79, 1.99, 1.99],
  });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.price_max), [2.49, 1.99, 2.09, 2.49, 2.69, 2.69]);
  assert.deepEqual(t[0]!.versions[0]!.energy.slice(0, 2).map((e) => e.time), [{ from: "08:00", to: "22:00" }, { from: "22:00", to: "08:00" }]);
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [undefined, undefined, 19.9, 59.9]);
  assert.throws(() => parseMoya(page.replace("dopłata", "zniżka"), packages), /surcharge/);
  assert.throws(() => parseMoya(page.replace("Taryfa nocna", "Taryfa weekendowa"), packages), /prices/);
  assert.throws(() => parseMoya(page, packages.replaceAll("30 dni", "7 dni")), /package/);
});

test("Budimex: night prices, only as long as the announcement matches the price page", () => {
  const [page, night] = [html("budimex"), html("budimex-night")];
  const t = parseBudimex(page, night);
  assert.deepEqual(prices(t), { "budimex-standard": [1.96, 1.69, 2.35, 2.08, 2.45, 2.18, 2.66, 2.39] });
  assert.equal(t[0]!.versions[0]!.valid_from, "2026-11-16");
  assert.deepEqual(t[0]!.versions[0]!.energy[1]!.time, { from: "22:00", to: "07:00", days: [1, 2, 3, 4, 5] });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "applies", rules: [
    { current: "AC", per_minute: 0.2583, after_minutes: 60, max: null, time: { from: "07:00", to: "22:00" } },
    { current: "DC", per_minute: 0.2583, after_minutes: 30, max: null },
  ] });
  assert.throws(() => parseBudimex(page.replace("do 2,66", "do 2,76"), night), /no longer match/);
  assert.throws(() => parseBudimex(page, night.replace("cenami brutto", "cenami netto")), /power class/);
});

test("Polenergia: prices in the SVG are matched to rows and columns", () => {
  const page = html("polenergia");
  const t = parsePolenergia(page);
  assert.deepEqual(prices(t), { "polenergia-app": [1.92, 2.62], "polenergia-adhoc": [2.25, 3.09] });
  assert.equal(t[0]!.versions[0]!.energy[1]!.precision, "from");
  assert.match(t[0]!.versions[0]!.notes!, /2,82 zł/);
  assert.throws(() => parsePolenergia(page.replace("Terminal płatniczy", "Karta RFID")), /Terminal/);
  assert.throws(() => parsePolenergia(page.replace("translate(338.8 311.2)", "translate(338.8 411.2)")), /unambiguously/);
  assert.throws(() => parsePolenergia(page.replace("Ceny brutto", "Ceny netto")), /VAT/);
});

test("Kaufland, Eleport, Enefit", () => {
  assert.deepEqual(prices(parseKauflandPl(html("kaufland"))), { "kaufland-adhoc": [1.85, 2.4] });
  assert.throws(() => parseKauflandPl(html("kaufland").replace("z VAT", "bez VAT")), /prices/);

  const eleport = parseEleport(html("eleport"));
  assert.deepEqual(prices(eleport), { "eleport-app": [2.29, 2.79] });
  assert.match(eleport[0]!.versions[0]!.notes!, /3 locations/);
  assert.throws(() => parseEleport(html("eleport").replaceAll("PLN", "EUR")), /prices/);
  assert.throws(() => parseEleport(html("eleport").replace("2,69 zł/kWh", "2,99 zł/kWh")), /more expensive/);

  const enefit = parseEnefit(html("enefit"));
  assert.deepEqual(prices(enefit), { "enefit-app": [1.98, 2.37, 2.69], "enefit-adhoc": [2.38, 2.84, 3.23] });
  assert.equal(enefit[0]!.versions[0]!.valid_from, "2026-11-01");
  assert.partialDeepStrictEqual(enefit[0]!.versions[0]!.blocking_fee, { rules: [
    { current: "AC", per_minute: 0.1667, after_minutes: 300 }, { per_minute: 0.3333, after_minutes: 30 }, { per_minute: 0.3333, after_minutes: 30 },
  ] });
  assert.throws(() => parseEnefit(html("enefit").replace("Ceny regularne", "Ceny promocyjne")), /prices/);
  assert.throws(() => parseEnefit(html("enefit").replace("powiększona", "pomniejszona")), /surcharge/);
});

test("Polish dates", () => {
  assert.equal(polishDate("1 listopada 2026"), "2026-11-01");
  assert.throws(() => polishDate("1 listopad 2026"));
});
