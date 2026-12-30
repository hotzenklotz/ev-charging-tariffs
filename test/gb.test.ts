import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseBeev } from "../src/providers/gb/beev.ts";
import { parseBeliev } from "../src/providers/gb/believ.ts";
import { parseBppulse } from "../src/providers/gb/bppulse.ts";
import { assertFullDay, clock, window } from "../src/providers/gb/british.ts";
import { parseChargy } from "../src/providers/gb/chargy.ts";
import { parseEvyve } from "../src/providers/gb/evyve.ts";
import { parseGridserve } from "../src/providers/gb/gridserve.ts";
import { parseInstavolt } from "../src/providers/gb/instavolt.ts";
import { parseMfg } from "../src/providers/gb/mfg.ts";
import { parseOsprey } from "../src/providers/gb/osprey.ts";
import { parseArnoldClark, parseLidl, parseSmartCharge } from "../src/providers/gb/retail.ts";
import { parseShell, parseUbitricity, tableUrls, type Tables } from "../src/providers/gb/shell.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const today = "2026-12-30";
const file = (name: string) => readFileSync(new URL(`./fixtures/gb/${name}`, import.meta.url), "utf8");
/** Like replaceAll, but fails if there is nothing to replace. */
const change = (text: string, from: string, to: string) => {
  assert.ok(text.includes(from), `"${from}" is not part of the excerpt`);
  return text.replaceAll(from, to);
};
/** One line per price rule, such as "DC 07:00-20:00 0.92" */
const lines = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => [
  e.current, e.power_kw && JSON.stringify(e.power_kw), e.time?.days?.join(""), e.time && `${e.time.from}-${e.time.to}`,
  e.precision === "from" && "from", e.price_max ? `${e.price}-${e.price_max}` : e.price,
].filter(Boolean).join(" "))]));
const fees = (ts: ParsedTariff[]) => ts.map((t) => t.versions[0]!.base_fee?.amount ?? null);
const blocking = (ts: ParsedTariff[]) => ts.map((t) => t.versions[0]!.blocking_fee);

test("times", () => {
  assert.deepEqual(["7am", "12am", "12pm", "8pm", "midnight", "22:00"].map(clock), ["07:00", "00:00", "12:00", "20:00", "00:00", "22:00"]);
  assert.throws(() => clock("13pm"), /Cannot read time/);
  assert.throws(() => window("7am"), /time window/);
  assert.doesNotThrow(() => assertFullDay([window("7am-8pm"), window("8pm-7am")], "x"));
  assert.throws(() => assertFullDay([window("7am-8pm"), window("9pm-7am")], "x"), /cover the day/);
  assert.throws(() => assertFullDay([window("7am-8pm"), window("7pm-7am")], "x"), /cover the day/);
});

test("InstaVolt: off-peak price only for the app", () => {
  const page = file("instavolt.html");
  assert.deepEqual(lines(parseInstavolt(page)), {
    "instavolt-app": ["DC 07:00-20:00 0.92", "DC 20:00-07:00 0.55"],
    "instavolt-adhoc": ["DC 0.92"],
  });
  assert.throws(() => parseInstavolt(change(page, "(20:00 – 07:00)", "(21:00 – 07:00)")), /cover the day/);
  assert.throws(() => parseInstavolt(change(page, "(all times)", "(weekdays)")), /price table/);
});

test("Gridserve: ranges, off-peak, Plus calculated from the discount", () => {
  const [page, terms] = [file("gridserve.html"), file("gridserve-terms.html")];
  const t = parseGridserve(page, terms);
  assert.deepEqual(lines(t), {
    "gridserve-adhoc": ["DC 0.85-0.92", "AC 0.59"],
    "gridserve-app": ["DC 0.85-0.92", "DC 22:00-06:00 0.59", "AC 0.59"],
    "gridserve-plus": ["DC 0.64-0.69", "DC 22:00-06:00 0.49"],
  });
  assert.deepEqual(fees(t), [null, null, 7.99]);
  assert.match(t[2]!.versions[0]!.notes!, /first 208 kWh/);
  assert.throws(() => parseGridserve(page, change(terms, "25%", "20%")), /contradictory discounts/);
  assert.throws(() => parseGridserve(change(page, "and pay 59p/kWh", "and pay 55p/kWh"), terms), /contradictory off-peak/);
  assert.throws(() => parseGridserve(change(page, "based on your location", "the same everywhere"), terms), /contactless price/);
});

test("MFG: app and standard price", () => {
  const page = file("mfg.html");
  assert.deepEqual(lines(parseMfg(page)), { "mfg-app": ["DC 0.59"], "mfg-adhoc": ["DC 0.79"] });
  assert.throws(() => parseMfg(change(page, "Standard rate", "Weekday rate")), /prices not found/);
});

test("Osprey: speeds for contactless, times in the app, no idle fee", () => {
  const page = file("osprey.html");
  const t = parseOsprey(page);
  assert.deepEqual(lines(t), {
    "osprey-app": ["DC 07:00-20:00 0.75", "DC 20:00-07:00 0.69"],
    "osprey-adhoc": ['DC {"at_least":150} 0.84', 'DC {"below":150} 0.79'],
  });
  assert.deepEqual(blocking(t), [{ status: "none" }, { status: "none" }]);
  assert.throws(() => parseOsprey(change(page, "Prices include VAT", "Prices exclude VAT")), /VAT/);
  assert.throws(() => parseOsprey(change(page, "84p/kWh", "from 84p/kWh")), /prices not found/);
});

test("Shell: links of the tables, ranges and Night Saver", () => {
  const json = file("shell.json");
  const tables = JSON.parse(file("shell-tables.json")) as Tables;
  assert.match(tableUrls(json).contactless, /\/shell-recharge-uk-contactless-august-2026\.csv$/);
  assert.match(tableUrls(json).onStreet, /\/shell-recharge-on-street-thirty-sept-2026\.csv$/);
  assert.throws(() => tableUrls(change(json, "shell-recharge-uk-shell-app-", "app-")), /not found unambiguously/);
  const t = parseShell(json, tables);
  const ac = 'AC {"up_to":22}';
  assert.deepEqual(lines(t), {
    "shell-adhoc": [`${ac} 0.64-0.79`, "DC 0.74-0.89"],
    "shell-app": [`${ac} 07:00-19:00 0.54-0.69`, `${ac} 19:00-07:00 from 0.6`, "DC 07:00-19:00 0.64-0.79", "DC 19:00-07:00 from 0.6"],
    "shell-subscription": ["DC 07:00-19:00 0.45-0.55", "DC 19:00-07:00 from 0.42"],
  });
  assert.deepEqual(fees(t), [null, null, 9.99]);
  assert.deepEqual(blocking(t).map((b) => b.status), ["none", "none", "none"]);
  assert.throws(() => parseShell(json, { ...tables, contactless: change(tables.contactless, "DC 50-300kW", "DC 50-150kW") }), /unexpected table/);
  assert.throws(() => parseShell(json, { ...tables, app: change(tables.app, "£0.60", "£0.65") }), /contradictory/);
  assert.throws(() => parseShell(change(json, "inc. VAT", "exc. VAT"), tables), /VAT/);
});

test("ubitricity: on-street prices of Shell, confirmed by its own page", () => {
  const [json, page] = [file("shell.json"), file("ubitricity.html")];
  const { onStreet } = JSON.parse(file("shell-tables.json")) as Tables;
  const t = parseUbitricity(json, onStreet, page);
  assert.deepEqual(lines(t), {
    "ubitricity-adhoc": ["AC 00:00-07:00 0.45", "AC 07:00-16:00 0.56", "AC 20:00-00:00 0.56", "AC 16:00-20:00 0.67"],
    "ubitricity-app": ["AC 0.54"],
    "ubitricity-subscription": ["AC 0.38"],
  });
  assert.deepEqual(fees(t), [null, null, 9.99]);
  assert.deepEqual(blocking(t)[0], { status: "possible", rules: [{
    current: "AC", power_kw: { at_least: 7, up_to: 22 }, per_minute: 0.05, after_minutes: 60, after_charging: true, max: null,
    time: { from: "08:00", to: "20:00" },
  }] });
  assert.throws(() => parseUbitricity(json, onStreet, change(page, "67p per kWh", "69p per kWh")), /differ/);
  assert.throws(() => parseUbitricity(json, change(onStreet, "4pm–8pm", "4pm–7pm"), page), /cover the day/);
});

test("bp pulse: third party, outdated entries", () => {
  const page = file("bppulse.html");
  const expected = ['AC {"below":8} 0.65', 'AC {"at_least":8,"below":50} 0.79-0.93', "DC 0.79-0.93"];
  const t = parseBppulse(page, today);
  assert.deepEqual(lines(t), { "bppulse-app": expected, "bppulse-adhoc": expected });
  assert.equal(t[0]!.versions[0]!.source.method, "third_party");
  assert.throws(() => parseBppulse(page, "2027-02-10"), NeedsReview);
  assert.throws(() => parseBppulse(change(page, "Pay as you go: 79p to 93p", "Pay as you go: from 79p"), today), /prices of/);
  assert.throws(() => parseBppulse(change(page, "updatedAt", "changed"), today), /date/);
});

test("Believ: night range, membership discount, overstay fees", () => {
  const page = file("believ.html");
  const t = parseBeliev(page);
  const ac = 'AC {"up_to":22}';
  assert.deepEqual(lines(t), {
    "believ-adhoc": [`${ac} 0.66`, `${ac} 00:00-06:00 0.55-0.66`, 'DC {"below":150} 0.74', 'DC {"at_least":150} 0.79'],
    "believ-member": [`${ac} 0.63`, `${ac} 00:00-06:00 0.52-0.63`, 'DC {"below":150} 0.68'],
  });
  assert.deepEqual(fees(t), [null, 5]);
  assert.deepEqual(blocking(t)[0], { status: "applies", rules: [
    { current: "AC", per_minute: 0.05, after_minutes: 60, after_charging: true, max: null, time: { from: "10:00", to: "18:00" } },
    { current: "DC", per_minute: 0.2, after_minutes: 60, after_charging: true, max: null },
  ] });
  assert.throws(() => parseBeliev(change(page, "55p", "85p")), /not below/);
  assert.throws(() => parseBeliev(change(page, "/month subscription", "/week subscription")), /membership/);
});

test("Be.EV: standard range, off-peak for members, Flexi", () => {
  const page = file("beev.html");
  const t = parseBeev(page);
  const [ultra, rapid, fast] = ['DC {"at_least":75}', 'DC {"over":25,"below":75}', 'AC {"up_to":25}'];
  assert.deepEqual(lines(t), {
    "beev-member": [
      `${ultra} 0.59-0.91`, `${ultra} 19:00-07:00 0.49`, `${rapid} 0.59-0.84`, `${rapid} 19:00-07:00 0.49`,
      `${fast} 0.25-0.59`, `${fast} 19:00-07:00 0.49`,
    ],
    "beev-flexi": ["0.39"],
    "beev-adhoc": [`${ultra} 0.59-0.91`, `${rapid} 0.59-0.84`, `${fast} 0.25-0.59`],
  });
  assert.deepEqual(fees(t), [null, 13.99, null]);
  assert.throws(() => parseBeev(change(page, "59p/kWh - 91p/kWh", "59p/kWh to 91p/kWh")), /prices of/);
  assert.throws(() => parseBeev(change(page, "Flexi", "Basic")), /Flexi/);
});

test("char.gy: weekdays and weekend", () => {
  const page = file("chargy.html");
  assert.deepEqual(lines(parseChargy(page)), { "chargy-adhoc": [
    "AC 12345 00:00-07:00 0.44", "AC 12345 07:00-16:00 0.63", "AC 12345 19:00-00:00 0.63", "AC 12345 16:00-19:00 0.75", "AC 67 00:00-00:00 0.54",
  ] });
  assert.throws(() => parseChargy(change(page, "4pm–7pm", "5pm–7pm")), /cover the day/);
  assert.throws(() => parseChargy(change(page, "all day, Saturday and Sunday", "Saturday")), /prices not found/);
});

test("evyve: weekend from Friday afternoon, overstay charges", () => {
  const [page, terms] = [file("evyve.html"), file("evyve-terms.html")];
  const t = parseEvyve(page, terms);
  assert.deepEqual(lines(t), {
    "evyve-app": ["DC 1234 00:00-00:00 0.69", "DC 5 00:00-17:00 0.69", "DC 5 17:00-00:00 0.48", "DC 67 00:00-00:00 0.48"],
    "evyve-adhoc": ["DC 0.85"],
  });
  assert.deepEqual(blocking(t)[0], { status: "possible", rules: [
    { current: "DC", per_minute: 0.5, max: null, after_minutes: 90 },
    { current: "DC", per_minute: 0.5, max: null, after_minutes: 10, after_charging: true },
  ] });
  assert.throws(() => parseEvyve(change(page, "Mon - Fri 5pm", "Mon - Fri 6pm"), terms), /do not meet/);
  assert.throws(() => parseEvyve(page, change(terms, "Rapid DC charging", "Charging")), /overstay/);
});

test("Lidl, Smart Charge, Arnold Clark", () => {
  const lidl = file("lidl.html");
  assert.deepEqual(lines(parseLidl(lidl)), { "lidl-plus": ["AC 0.4", "DC 0.59"], "lidl-adhoc": ["AC 0.55", "DC 0.74"] });
  assert.throws(() => parseLidl(change(lidl, "Rapid Charger Tariff", "Rapid")), /prices not found/);

  const smart = file("smart-charge.html");
  const t = parseSmartCharge(smart);
  assert.deepEqual(lines(t), { "smart-charge-adhoc": ['DC {"at_least":150} 0.79', 'AC {"up_to":22} 0.49'] });
  assert.deepEqual(blocking(t), [{ status: "applies", rules: [
    { current: "DC", power_kw: { at_least: 150 }, per_minute: 0.24, after_minutes: 90, max: 25 },
  ] }]);
  assert.throws(() => parseSmartCharge(change(smart, "is maximum 79p", "starts at 79p")), /prices not found/);
  assert.throws(() => parseSmartCharge(change(smart, "150kW+", "50kW+")), /power/);

  const [clark, plan] = [file("arnold-clark.html"), file("arnold-clark-subscription.html")];
  const a = parseArnoldClark(clark, plan);
  assert.deepEqual(lines(a), { "arnold-clark-adhoc": ["DC 0.55"], "arnold-clark-subscription": ["DC 0.39"] });
  assert.deepEqual(fees(a), [null, 8.99]);
  assert.throws(() => parseArnoldClark(change(clark, "£0.55p", "£0.59p"), plan), /contradictory/);
});
