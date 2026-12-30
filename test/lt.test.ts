import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEldrive, parseElektrum, parseEleport, parseIgnitis, parseLidl } from "../src/providers/lt/networks.ts";
import { networks, parseRegister } from "../src/providers/lt/register.ts";
import { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const today = "2026-12-30";
const file = (name: string) => readFileSync(new URL(`./fixtures/lt/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) =>
  Object.fromEntries(ts.map((t) => [ParsedTariff.parse(t).id, t.versions[0]!.energy.map((e) => e.price_max ? [e.price, e.price_max] : e.price)]));

test("Ignitis ON: ranges per power class, plans, blocking fee", () => {
  const [page, plans] = [file("ignitis.html"), file("ignitis-plans.html")];
  const t = parseIgnitis(page, plans);
  assert.deepEqual(prices(t), {
    "ignitis-on-standard": [[0.27, 0.39], [0.32, 0.39], [0.39, 0.47]],
    "ignitis-on-fiksuotas": [0.35],
    "ignitis-on-lankstus": [[0.22, 0.34], [0.27, 0.34], [0.34, 0.42]],
  });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [undefined, 9.99, 9.99]);
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 44 }, { at_least: 45, up_to: 149 }, { at_least: 150 }]);
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, {
    status: "applies", rules: [{ current: "DC", per_minute: 0.1, after_minutes: 15, after_charging: true, max: null }],
  });
  assert.throws(() => parseIgnitis(page.replace("0,27-0,39", "0,27"), plans), /prices/);
  assert.throws(() => parseIgnitis(page.replaceAll("su PVM", "be PVM"), plans), /VAT/);
  assert.throws(() => parseIgnitis(page.replace("0,10 Eur/min.", "nustatytas"), plans), /blocking fee/);
  assert.throws(() => parseIgnitis(page, plans.replace("0,05 €/kWh nuolaida", "5 % nuolaida")), /Lankstus/);
});

test("Eldrive: regular prices and plans", () => {
  const page = file("eldrive.html");
  const t = parseEldrive(page);
  assert.deepEqual(prices(t), { "eldrive-app": [0.35, 0.45], "eldrive-smart": [0.31, 0.39], "eldrive-pro": [0.29, 0.31] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.precision), ["exact", "from"]);
  assert.deepEqual(t.slice(1).map((x) => x.versions[0]!.base_fee), [{ amount: 5.9, per: "month" }, { amount: 11.9, per: "month" }]);
  assert.throws(() => parseEldrive(page.replace("su PVM", "be PVM")), /prices/);
  assert.throws(() => parseEldrive(page.replace("iki 250 kWh", "visam")), /terms/);
  assert.throws(() => parseEldrive(page.replace("Eldrive PRO", "Eldrive MAX")), /plan PRO/);
});

test("Elektrum Drive, Lidl", () => {
  const elektrum = file("elektrum.html"), lidl = file("lidl.html");
  assert.deepEqual(prices(parseElektrum(elektrum)), { "elektrum-app": [0.291, [0.31, 0.369], [0.31, 0.411]] });
  assert.throws(() => parseElektrum(elektrum.replace("0,291 Eur/kWh", "0,291 Eur/min")), /prices/);
  assert.deepEqual(prices(parseLidl(lidl)), { "lidl-adhoc": [0.36, 0.43] });
  assert.throws(() => parseLidl(lidl.replace("DC: 0,43", "DC: nuo 0,43")), /prices/);
});

test("Eleport: prices from the tab for Lithuania", () => {
  const page = file("eleport.html");
  const [t] = parseEleport(page);
  assert.deepEqual(prices([t!]), { "eleport-app": [0.39, 0.41] });
  assert.ok(t!.versions[0]!.energy.every((e) => e.precision === "from"));
  assert.match(t!.versions[0]!.notes!, /up to 0\.49 €/);
  assert.throws(() => parseEleport(page.replace("Lietuva", "Lithuania")), /not found unambiguously/);
  assert.throws(() => parseEleport(page.replace("0.45 €/kWh", "0.35 €/kWh")), /exceptions/);
  assert.throws(() => parseEleport(page.replace("0.41 €/kWh*", "0.41 €/min*")), /prices/);
});

test("Via Lietuva register: prices incl. VAT per network", () => {
  const [locations, tariffs] = [file("register-locations.json"), file("register-tariffs.json")];
  // The excerpt only has a few stations.
  const parse = (name: keyof typeof networks, l = locations, t = tariffs, day = today) =>
    parseRegister(l, t, { ...networks[name], minStations: 1 }, day);
  assert.deepEqual(prices(parse("enefit")), { "enefit-adhoc": [0.3, 0.35, 0.49] });
  assert.deepEqual(prices(parse("vilnius")), { "vilniaus-apsvietimas-adhoc": [0.29, 0.3, 0.3] });
  assert.deepEqual(prices(parse("stateRoads")), { "via-lietuva-adhoc": [0.46, 0.46] });
  assert.deepEqual(prices(parse("neste")), { "neste-adhoc": [0.39] });
  assert.deepEqual(prices(parse("inbalance")), { "inbalance-grid-adhoc": [[0.21, 0.38], [0.29, 0.39]] });
  const kaunas = parse("kaunas"); // reported incl. VAT
  assert.deepEqual(prices(kaunas), { "kaunas-adhoc": [0.27, 0.27] });
  assert.equal(kaunas[0]!.versions[0]!.energy[0]!.session_fee, 0.23);
  assert.equal(kaunas[0]!.versions[0]!.source.method, "third_party");

  assert.throws(() => parseRegister(locations, tariffs, networks.enefit, today), /only 4 stations/);
  assert.throws(() => parse("enefit", locations, tariffs, "2027-01-20"), NeedsReview);
  assert.throws(() => parse("enefit", locations, tariffs.replaceAll('"21.0000"', "null")), /too few prices/);
  assert.throws(() => parse("neste", locations, tariffs.replace('"0.3223","type":"ENERGY"', '"0.3223","type":"TIME"')), /too few prices/);
  assert.throws(() => parse("enefit", locations, tariffs.replace('"price":"0.2893"', '"price":"0.2500"')), /too few prices/); // depends on the day
  const otherTariff = locations.replace('"max_electric_power":320000', '"max_electric_power":40000');
  assert.throws(() => parse("enefit", otherTariff), /several prices/);
});
