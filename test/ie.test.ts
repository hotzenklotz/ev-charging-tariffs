import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseBrite } from "../src/providers/ie/brite.ts";
import { parseEsb } from "../src/providers/ie/esb.ts";
import { parseEzo } from "../src/providers/ie/ezo.ts";
import { englishDate, outside, window } from "../src/providers/ie/irish.ts";
import { parseLidl } from "../src/providers/ie/lidl.ts";
import { parseSource } from "../src/providers/ie/source.ts";
import { parseWeev } from "../src/providers/ie/weev.ts";
import type { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/ie/${name}`, import.meta.url), "utf8");
/** Like replaceAll, but fails if there is nothing to replace. */
const change = (text: string, from: string, to: string) => {
  assert.ok(text.includes(from), `"${from}" is not part of the excerpt`);
  return text.replaceAll(from, to);
};
/** One line per price rule, such as "DC 07:00-20:00 0.92" */
const lines = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => [
  e.current, e.power_kw && JSON.stringify(e.power_kw), e.location?.id, e.time && `${e.time.from}-${e.time.to}`,
  e.price_max ? `${e.price}-${e.price_max}` : e.price,
].filter(Boolean).join(" "))]));
const fees = (ts: ParsedTariff[]) => ts.map((t) => t.versions[0]!.base_fee?.amount ?? null);
const blocking = (ts: ParsedTariff[]) => ts.map((t) => t.versions[0]!.blocking_fee);

test("dates and times", () => {
  assert.deepEqual(["2nd November 2026", "7 December 2026"].map(englishDate), ["2026-11-02", "2026-12-07"]);
  assert.throws(() => englishDate("2 Nov 2026"), /Cannot read date/);
  assert.deepEqual(window("10pm–7am"), { from: "22:00", to: "07:00" });
  assert.deepEqual(window("12am – 5am"), { from: "00:00", to: "05:00" });
  assert.deepEqual(outside(window("midnight to 7am")), { from: "07:00", to: "00:00" });
  for (const bad of ["13pm-7am", "7am", "7am-8am-9am"]) assert.throws(() => window(bad), /time window/, bad);
});

test("ESB: prices for Ireland, off-peak, overstay fee", () => {
  const page = file("esb.html");
  const t = parseEsb(page);
  assert.deepEqual(lines(t), {
    "esb-payg": ['{"up_to":48} 0.7', 'DC {"at_least":49} 0.83'],
    "esb-charge-lite": ['{"up_to":48} 0.65', 'DC {"at_least":49} 0.78'],
    "esb-charge-smart": [
      '{"up_to":48} 07:00-21:00 0.65', '{"up_to":48} 21:00-07:00 0.52',
      'DC {"at_least":49} 07:00-21:00 0.78', 'DC {"at_least":49} 21:00-07:00 0.66',
    ],
    "esb-adhoc": ['{"up_to":48} 0.72', 'DC {"at_least":49} 0.85'],
  });
  assert.deepEqual(fees(t), [null, 4.79, 6.99, null]);
  assert.deepEqual(t.map((x) => x.versions[0]!.valid_from), Array(4).fill("2026-11-02"));
  for (const fee of blocking(t)) assert.deepEqual(fee, { status: "applies", rules: [
    { power_kw: { up_to: 48 }, per_minute: 0.5, after_minutes: 600, max: 22.5 },
    { current: "DC", power_kw: { at_least: 49 }, per_minute: 0.5, after_minutes: 45, max: 22.5 },
  ] });
  // 0.83 is stated in the plan and in the terms.
  assert.throws(() => parseEsb(page.replace("€0.83", "€0.84")), /contradictory prices for "Pay-As-You-Go"/);
  assert.throws(() => parseEsb(change(page, "Pricing Terms (Ireland)", "Pricing Terms")), /price table/);
  assert.throws(() => parseEsb(change(page, "inclusive of VAT", "exclusive of VAT")), /VAT/);
  assert.throws(() => parseEsb(change(page, "Maximum overstay fee", "Typical overstay fee")), /overstay fee/);
});

test("EZO: PAYG and subscriptions with night rates", () => {
  const page = file("ezo.html");
  const t = parseEzo(page);
  assert.deepEqual(lines(t), {
    "ezo-payg": ["AC 0.67", "DC 0.79"],
    "ezo-everyday": ["AC 0.61", "DC 0.73"],
    "ezo-miles": ["AC 07:00-22:00 0.58", "AC 22:00-07:00 0.52", "DC 07:00-22:00 0.7", "DC 22:00-07:00 0.65"],
    "ezo-pro": ["AC 07:00-22:00 0.55", "AC 22:00-07:00 0.5", "DC 07:00-22:00 0.67", "DC 22:00-07:00 0.62"],
  });
  assert.deepEqual(fees(t), [null, 4.99, 9.99, 19.99]);
  assert.deepEqual(blocking(t), Array(4).fill({ status: "unknown" }));
  assert.throws(() => parseEzo(change(page, ">Miles<", ">Distance<")), /"Miles" not found/);
  assert.throws(() => parseEzo(change(page, "Night rates apply 10pm", "Night rates apply 11pm")), /not found unambiguously/);
  assert.throws(() => parseEzo(change(page, "and include VAT", "and exclude VAT")), /VAT/);
});

test("Lidl: AC and DC", () => {
  const page = file("lidl.html");
  assert.deepEqual(lines(parseLidl(page)), { "lidl-adhoc": ["AC 0.61", "DC 0.63"] });
  assert.throws(() => parseLidl(change(page, "€0.61c/kWh", "€0.61c/kWh with the app").replace("only €0.63c", "from €0.63c")), /prices/);
});

test("Weev: prices for the Republic of Ireland, night rate only at some locations", () => {
  const [page, promotions] = [file("weev.html"), file("weev-promotions.html")];
  const t = parseWeev(page, promotions);
  assert.deepEqual(lines(t), {
    "weev-app": ["AC 0.59", "DC 07:00-22:00 0.71", "DC 22:00-07:00 0.5-0.71"],
    "weev-member": ["AC 0.54", "DC 07:00-22:00 0.65", "DC 22:00-07:00 0.5-0.65"],
    "weev-adhoc": ["AC 0.62", "DC 0.74"],
  });
  assert.deepEqual(fees(t), [null, 4.99, null]);
  const day = { from: "07:00", to: "22:00" }, night = { from: "22:00", to: "07:00" };
  const fee = { current: "DC", per_minute: 0.5, max: null };
  assert.deepEqual(blocking(t)[0], { status: "applies", rules: [
    { ...fee, after_minutes: 65, session_start: day }, { ...fee, after_minutes: 240, session_start: night },
  ] });
  assert.deepEqual(blocking(t)[2], { status: "applies", rules: [{ ...fee, after_minutes: 65 }] });
  // The connection charge is only part of the excerpt as an HTML comment.
  assert.throws(() => parseWeev(change(change(page, "<!-- <p>", "<p>"), "</p> -->", "</p>"), promotions), /connection charge/);
  assert.throws(() => parseWeev(change(page, "€0.65", "€0.66"), promotions), /contradictory prices for "My Weev Member"/);
  assert.throws(() => parseWeev(page, change(promotions, "/ €0.50", "/ €0.48")), /contradictory night prices/);
  assert.throws(() => parseWeev(change(page, 'name="Republic of Ireland"', 'name="Ireland"'), promotions), /price table/);
});

test("Source: Irish prices from the data of the page", () => {
  const page = file("source.html");
  const t = parseSource(page);
  assert.deepEqual(lines(t), {
    "source-adhoc": ["DC 0.73"],
    "source-entry": ["DC 0.66"],
    "source-premium": ["DC 05:00-00:00 0.61", "DC 00:00-05:00 0.51"],
    "source-taxi": ["DC 05:00-00:00 0.61", "DC 00:00-05:00 0.51"],
  });
  assert.deepEqual(fees(t), [null, null, 6.99, 4.99]);
  assert.equal(t[3]!.eligibility!.type, "membership");
  assert.equal(t[3]!.versions[0]!.notes, "Promotion: first 3 months free.");
  assert.throws(() => parseSource(change(page, "£<!-- -->0.90", "£<!-- -->0.95")), /contradicts the page/);
  assert.throws(() => parseSource(change(page, "12am – 5am", "1am – 5am")), /do not cover the day/);
  assert.throws(() => parseSource(change(page, "rateEire", "rateIreland")), /price data/);
});

test("Brite: day, night, AC at one site, membership", () => {
  const page = file("brite.html");
  const t = parseBrite(page);
  const rest = ["DC 00:00-07:00 0.6", "AC brite-ultra-sandy-road 0.58"];
  assert.deepEqual(lines(t), { "brite-adhoc": ["DC 07:00-00:00 0.72", ...rest], "brite-member": ["DC 07:00-00:00 0.66", ...rest] });
  assert.deepEqual(fees(t), [null, 3.99]);
  assert.equal(t[0]!.versions[0]!.valid_from, "2026-12-07");
  assert.deepEqual(blocking(t)[0], { status: "applies", rules: [
    { current: "DC", per_minute: 0.33, after_minutes: 50, max: null },
    { current: "AC", per_minute: 0.055, after_minutes: 180, max: null, time: { from: "10:00", to: "18:00" } },
  ] });
  assert.throws(() => parseBrite(change(page, "refunds 6c", "refunds 8c")), /contradictory member price/);
  assert.throws(() => parseBrite(change(page, "All prices include VAT", "All prices exclude VAT")), /VAT/);
});
