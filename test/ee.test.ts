import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEleport } from "../src/providers/ee/eleport.ts";
import { parseEnefit } from "../src/providers/ee/enefit.ts";
import { parseAlexela, parseTerminal } from "../src/providers/ee/fuel.ts";
import { parseIgnitis } from "../src/providers/ee/ignitis.ts";
import { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30
const html = (name: string) => readFileSync(new URL(`./fixtures/ee/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) =>
  Object.fromEntries(ts.map((t) => [ParsedTariff.parse(t).id, t.versions[0]!.energy.map((e) => e.price_max ? [e.price, e.price_max] : e.price)]));
const fees = (t: ParsedTariff) => t.versions[0]!.blocking_fee;
/** Fails if the text to be replaced is not in the page. */
const edit = (page: string, from: string | RegExp, to: string) => {
  assert.notEqual(page.replace(from, to), page, `${from} not in fixture`);
  return page.replace(from, to);
};

test("Enefit: day and night prices at own stations, not those at Eleport stations", () => {
  const page = html("enefit");
  const t = parseEnefit(page);
  assert.deepEqual(prices(t), {
    "enefit-registered": [0.33, 0.27, 0.45, 0.41], "enefit-adhoc": [0.42, 0.54], "enefit-customer": [0.297, 0.243, 0.4, 0.369],
  });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => [e.power_kw, e.time]), [
    [{ up_to: 100 }, { from: "08:00", to: "21:00" }], [{ up_to: 100 }, { from: "21:00", to: "08:00" }],
    [{ over: 100 }, { from: "08:00", to: "21:00" }], [{ over: 100 }, { from: "21:00", to: "08:00" }],
  ]);
  const [slow, fast] = [
    { power_kw: { up_to: 100 }, per_minute: 0.05, after_minutes: 360, max: null }, { power_kw: { over: 100 }, per_minute: 0.1, after_minutes: 90, max: null },
  ];
  const registered = { status: "applies", rules: [{ ...slow, time: { from: "08:00", to: "21:00" } }, fast] };
  assert.deepEqual(t.map(fees), [registered, { status: "applies", rules: [slow, fast] }, registered]);
  assert.equal(t[2]!.eligibility!.type, "energy_contract");
  assert.throws(() => parseEnefit(edit(page, ">0,45<", ">alates 0,45<")), /prices üle/);
  assert.throws(() => parseEnefit(edit(page, "21:00–08:00", "22:00–08:00")), /whole day/);
  assert.throws(() => parseEnefit(edit(page, "sisaldavad käibemaksu", "ei sisalda käibemaksu")), /price list/);
  assert.throws(() => parseEnefit(edit(page, "Eleport hinnad", "Hinnad")), /price list/);
});

test("Eleport: prices for Estonia, more expensive locations", () => {
  const page = html("eleport");
  const t = parseEleport(page);
  assert.deepEqual(prices(t), { "eleport-adhoc": [0.29, 0.32, 0.39] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => [e.precision, e.current, e.power_kw]), [
    ["exact", "AC", { up_to: 22 }], ["exact", "DC", { up_to: 50 }], ["from", "DC", { over: 50 }],
  ]);
  assert.match(t[0]!.versions[0]!.notes!, /3 locations cost up to 0\.46 €/);
  assert.deepEqual(fees(t[0]!), { status: "unknown" }); // the time tariff on the page is for Latvia
  assert.throws(() => parseEleport(edit(page, "Eesti", "Soome")), /tab for Estonia/);
  assert.throws(() => parseEleport(edit(page, "0.32 €/kWh", "0.32 €/min")), /prices/);
  assert.throws(() => parseEleport(edit(page, "0,46 €/kWh", "0,36 €/kWh")), /special prices/);
});

test("Ignitis ON: regular price ranges during and after the promotion", () => {
  const page = html("ignitis");
  const t = parseIgnitis(page);
  const regular = { "ignitis-on-adhoc": [[0.26, 0.3], [0.32, 0.35], [0.36, 0.39]] };
  assert.deepEqual(prices(t), regular);
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 22 }, { over: 22, below: 150 }, { at_least: 150 }]);
  assert.match(t[0]!.versions[0]!.notes!, /promotion with lower prices runs 1\.10\.–31\.12\.2026\./);
  const after = page.replace(/1\.10\.–31\.12\.2026/g, "").replace(/<strong>0,\d\d-0,\d\d<\/strong>/g, "").replace(/<(\/?)s>/g, "<$1strong>");
  assert.deepEqual(prices(parseIgnitis(after)), regular);
  assert.doesNotMatch(parseIgnitis(after)[0]!.versions[0]!.notes!, /promotion/);
  assert.throws(() => parseIgnitis(edit(page, "<s>0,32–0,35</s>", "0,32–0,35")), /unclear promotion/);
  assert.throws(() => parseIgnitis(edit(page, "23–149", "23–99")), /price for "Kiire laadimine"/);
  assert.throws(() => parseIgnitis(page.replaceAll("kehtivad ainult", "kehtivad ka")), /scope/);
});

test("Alexela: price ranges and time fee", () => {
  const page = html("alexela");
  const t = parseAlexela(page);
  assert.deepEqual(prices(t), { "alexela-app": [[0.28, 0.35], [0.28, 0.39], [0.42, 0.49]] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 22 }, { over: 22, up_to: 50 }, { over: 50 }]);
  assert.deepEqual(fees(t[0]!), { status: "applies", rules: [
    { power_kw: { over: 22, up_to: 50 }, per_minute: 0.1, after_minutes: 90, max: null },
    { power_kw: { over: 50 }, per_minute: 0.2, after_minutes: 60, max: null },
  ] });
  assert.throws(() => parseAlexela(edit(page, "0,42-0,49", "al 0,42")), /prices/);
  assert.throws(() => parseAlexela(edit(page, "(€/kWh)", "(€/min)")), /prices/);
  assert.throws(() => parseAlexela(edit(page, "kõikidele klientidele, kes", "äriklientidele, kes")), /who can use/);
});

test("Terminal: general price, discounts and time fee", () => {
  const page = html("terminal");
  const t = parseTerminal(page);
  assert.deepEqual(prices(t), {
    "terminal-adhoc": [0.31, 0.35, 0.41], "terminal-regular": [0.29, 0.33, 0.39],
    "terminal-nupukas": [0.21, 0.25, 0.31], "terminal-pro": [0.16, 0.2, 0.26],
  });
  assert.deepEqual(t.map((x) => x.eligibility?.type), [undefined, undefined, "energy_contract", "energy_contract"]);
  assert.match(t[0]!.versions[0]!.notes!, /Ülemiste City AC costs 0\.32 €/);
  assert.match(t[1]!.versions[0]!.notes!, /3 cents in the month after charging at least 100 kWh/);
  for (const x of t) assert.deepEqual(fees(x), { status: "applies", rules: [
    { power_kw: { up_to: 22 }, per_minute: 0.05, after_minutes: 360, max: null, time: { from: "09:00", to: "23:00" }, session_start: { from: "00:00", to: "17:00" } },
    { power_kw: { over: 22, up_to: 50 }, per_minute: 0.1, after_minutes: 90, max: null },
    { power_kw: { over: 50 }, per_minute: 0.1, after_minutes: 60, max: null },
  ] });
  assert.throws(() => parseTerminal(edit(page, "0.35 €/kWh", "alates 0.35 €/kWh")), /prices/);
  assert.throws(() => parseTerminal(edit(page, "-15 s/kWh", "-15 %")), /discount Pro/);
  assert.throws(() => parseTerminal(edit(page, "ajatariif ei rakendu", "ajatariif rakendub")), /prices/);
});
