import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dutchDate, upcomingDate } from "../src/providers/nl/dutch.ts";
import { parseLidl } from "../src/providers/nl/lidl.ts";
import { parseQwello } from "../src/providers/nl/qwello.ts";
import { parseShell } from "../src/providers/nl/shell.ts";
import { parseTotalenergies } from "../src/providers/nl/totalenergies.ts";
import { parseVattenfall } from "../src/providers/nl/vattenfall.ts";
import { parseVelian } from "../src/providers/nl/velian.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const today = "2026-12-30";
const file = (name: string) => readFileSync(new URL(`./fixtures/nl/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));
/** One line per price rule, such as "AC den-haag 0.4619" */
const lines = (t: ParsedTariff, version = 0) => t.versions[version]!.energy.map((e) => [
  e.current, e.location?.id, e.power_kw && JSON.stringify(e.power_kw), e.time && `${e.time.from}-${e.time.to}`,
  e.price_max ? `${e.price}-${e.price_max}` : e.price,
].filter(Boolean).join(" "));

test("Vattenfall: concession areas, off-peak hours, announced prices", () => {
  const [html, smart] = [file("vattenfall.html"), file("vattenfall-smart.html")];
  const [t] = parseVattenfall(html, smart, today);
  const unchanged = [
    "AC metropoolregio-amsterdam-mra-2021 0.5222",
    "AC metropoolregio-amsterdam-mra-2024 0.3674",
    "AC metropoolregio-amsterdam-mra-2024 09:00-17:00 0.3474",
    "AC metropoolregio-amsterdam-mra-2024 21:00-06:00 0.3474",
    'DC mcdonalds {"below":150} 0.6534',
    'DC mcdonalds {"at_least":150} 0.7744',
  ];
  assert.deepEqual(lines(t!), [
    "AC 0.3256-0.5222",
    "AC noord-brabant-en-limburg-2017-en-2020 0.3256",
    "AC noord-brabant-en-limburg-2024 0.4903",
    "AC noordwijk 0.4899",
    "AC gelderland-en-overijssel 0.3624",
    "AC den-haag 0.4619",
    ...unchanged,
  ]);
  assert.deepEqual(t!.versions.map((v) => v.valid_from), [null, "2027-01-01"]);
  assert.deepEqual(lines(t!, 1), [
    "AC 0.3401-0.5222",
    "AC noord-brabant-en-limburg-2017-en-2020 0.3401",
    "AC noord-brabant-en-limburg-2024 0.5203",
    "AC noordwijk 0.4899",
    "AC gelderland-en-overijssel 0.3624",
    "AC den-haag 0.5185",
    ...unchanged,
  ]);
  // Shortly after the change, the page may still show both columns.
  assert.equal(parseVattenfall(html, smart, "2027-01-05")[0]!.versions[1]!.valid_from, "2027-01-01");
  assert.throws(() => parseVattenfall(html.replaceAll("incl. 21% btw", "excl. btw"), smart, today), /not found/);
  assert.throws(() => parseVattenfall(html.replace("per 1 januari", "straks"), smart, today), /announced/);
  assert.throws(() => parseVattenfall(html.replace("(150 kW)", "(300 kW)"), smart, today), /unknown row/);
  assert.throws(() => parseVattenfall(html, "", today), /peak hours/);
});

test("TotalEnergies: concession areas, time blocks and power levels", () => {
  const html = file("totalenergies.html");
  const [t] = parseTotalenergies(html);
  assert.deepEqual(lines(t!), [
    "AC 0.36-0.53",
    "DC 0.54-0.86",
    "AC provincies-zuid-holland-zeeland-regio-zuidwest 0.38",
    "AC gemeente-utrecht 0.46",
    ...["00:00-03:00 0.44", "03:00-05:00 0.41", "05:00-07:00 0.45", "07:00-10:00 0.48", "10:00-14:00 0.47", "14:00-16:00 0.51",
      "16:00-20:00 0.53", "20:00-22:00 0.5", "22:00-00:00 0.47"].map((l) => `AC gemeente-utrecht-dynamische-tarieven ${l}`),
    "AC gemeente-amsterdam 0.45",
    "AC provincies-flevoland-noord-holland-en-utrecht-mra-e-2-t-m-5 0.5",
    "AC mra-e-6 0.38",
    ...["00:00-06:00 0.36", "06:00-10:00 0.38", "10:00-16:00 0.36", "16:00-22:00 0.38", "22:00-00:00 0.36"]
      .map((l) => `AC mra-e-6-dynamische-tarieven ${l}`),
    "AC provincie-friesland 0.41",
    "DC gemeente-amsterdam 0.61",
    "DC gemeente-den-haag 0.71",
    "DC gemeente-rotterdam 0.68",
    'DC gemeente-utrecht {"up_to":50} 0.72',
    'DC gemeente-utrecht {"over":50,"up_to":100} 0.86',
    'DC gemeente-utrecht {"over":100} 0.86',
    "DC provincies-flevoland-noord-holland-en-utrecht-mra-e 0.54",
    "DC deudekom 0.76",
    "DC roosendaal 0.74",
  ]);
  assert.deepEqual(t!.versions[0]!.blocking_fee, { status: "none" });
  assert.throws(() => parseTotalenergies(html.replaceAll("incl. btw", "")), /not found/);
  assert.throws(() => parseTotalenergies(html.replace("<p>€0,53</p>", "")), /cannot read row/);
  assert.throws(() => parseTotalenergies(html.replace("geen blokkeertarieven", "blokkeertarieven")), /blocking fees/);
});

test("Shell: own network only, with transaction fee", () => {
  const json = file("shell.json");
  const t = parseShell(json);
  assert.deepEqual(prices(t), { "shell-basic": [0.78], "shell-premium": [0.59] });
  assert.deepEqual(t.map((x) => x.kind), ["registered", "subscription"]);
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee), [null, { amount: 7.99, per: "month" }]);
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[0]!.session_fee), [0.35, 0.35]);
  assert.throws(() => parseShell(json.replace("Snelladen € 0,78", "Snelladen vanaf € 0,78")), /Basic/);
  assert.throws(() => parseShell(json.replaceAll("transactiekosten", "kosten")), /Basic/);
});

test("Lidl: app and website", () => {
  const html = file("lidl.html");
  assert.deepEqual(prices(parseLidl(html)), { "lidl-plus": [0.49, 0.55], "lidl-adhoc": [0.55, 0.6] });
  assert.throws(() => parseLidl(html.replace("€ 0.55 €/kWh (DC)", "vanaf € 0.55 €/kWh (DC)")), /Lidl Plus/);
  assert.throws(() => parseLidl(html + html.replaceAll("0.60", "0.65")), /Lidl\.nl/);
});

test("Qwello: energy price and connection fee per hour", () => {
  const html = file("qwello.html");
  const t = parseQwello(html);
  assert.deepEqual(prices(t), { "qwello-adhoc": [0.67, 0.78] });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "applies", rules: [
    { current: "AC", per_minute: 0.005, after_minutes: 0, max: null },
    { current: "DC", per_minute: 0.02017, after_minutes: 0, max: null },
  ] });
  assert.throws(() => parseQwello(html.replace("inclusief btw", "exclusief btw")), /prices/);
  assert.throws(() => parseQwello(html.replaceAll("per uur", "per minuut")), /prices/);
});

test("Velian: contracts from a comparison site, fails when outdated", () => {
  const pages = ["amsterdam", "utrecht", "noord-holland-flevoland-utrecht", "groningen-drenthe", "zuid-holland-zeeland"].map((r) => file(`velian-${r}.html`));
  const [t] = parseVelian(pages, today);
  assert.deepEqual(lines(t!), [
    "AC 0.39-0.57", "AC ams 0.39", "AC amp1 0.47", "AC utr 0.57", "AC nhfu 0.44", "AC grdr 0.5", "AC sgzh2 0.45", "AC sgzwn 0.39",
  ]);
  assert.equal(t!.versions[0]!.source.method, "third_party");
  assert.throws(() => parseVelian(pages.slice(0, 4), "2027-01-19"), NeedsReview); // last read on 2026-12-04
  assert.throws(() => parseVelian(pages, "2027-01-02"), NeedsReview); // "vast tarief 2026"
  assert.throws(() => parseVelian([pages[0]!.replaceAll("Velian", "X")], today), /no prices/);
  assert.throws(() => parseVelian([pages[0]!.replace("Per kWh", "Per uur")], today), /columns/);
});

test("Dutch dates", () => {
  assert.equal(dutchDate("4 december 2026"), "2026-12-04");
  assert.throws(() => dutchDate("4 dec 2026"));
  assert.equal(upcomingDate("1 januari", "2026-12-30"), "2027-01-01");
  assert.equal(upcomingDate("1 januari", "2027-01-10"), "2027-01-01");
  assert.equal(upcomingDate("1 april", "2027-01-10"), "2027-04-01");
});
