import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseIwb } from "../src/providers/ch/iwb.ts";
import { parseJoya } from "../src/providers/ch/joya.ts";
import { parseAgrola, parseTesla } from "../src/providers/ch/pv-strom.ts";
import { parseAmag, parseLidl, parseMigrol, parseSocar } from "../src/providers/ch/retail.ts";
import { parseShell } from "../src/providers/ch/shell.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/ch/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));
const maxima = (t: ParsedTariff) => t.versions[0]!.energy.map((e) => e.price_max);

test("JOYA: range without subscription, fixed prices with one, credit card surcharge", () => {
  const html = file("joya.html");
  const t = parseJoya(html);
  assert.deepEqual(prices(t), {
    "joya-adhoc": [0.5, 0.59, 0.69], "joya-free": [0.45, 0.54, 0.64], "joya-plus": [0.44, 0.52, 0.59], "joya-max": [0.39, 0.44, 0.49],
  });
  assert.deepEqual(maxima(t[0]!), [0.59, 0.69, 0.79]);
  assert.deepEqual(maxima(t[1]!), [0.54, 0.64, 0.74]);
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [undefined, undefined, 4.9, 11.9]);
  assert.throws(() => parseJoya(html.replace("23 - 99 kW CHF 0.52", "23 - 149 kW CHF 0.52")), /plan "plus"/);
  assert.throws(() => parseJoya(html.replace("Ab 100 kW CHF 0.49", "Ab 100 kW CHF 0.49 - 0.59")), /plan "max"/);
  assert.throws(() => parseJoya(html.replace("günstiger als Kreditkartenpreis", "günstiger")), /credit card/);
});

test("Shell: prices per access, blocking fee from 100 kW", () => {
  const json = file("shell.json");
  const t = parseShell(json);
  assert.deepEqual(prices(t), { "shell-adhoc": [0.69, 0.79], "shell-basic": [0.49, 0.69], "shell-e-deal": [0.37, 0.52] });
  assert.ok(t.every((x) => x.versions[0]!.energy.every((e) => e.precision === "from")));
  assert.deepEqual(t[2]!.versions[0]!.base_fee, { amount: 9.9, per: "month" });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, {
    status: "applies", rules: [{ power_kw: { at_least: 100 }, per_minute: 0.25, after_minutes: 60, max: null }],
  });
  assert.throws(() => parseShell(json.replaceAll("Lademinute", "Minute")), /prices of/);
  assert.throws(() => parseShell(json.replace("inkl. 8,1% MwSt.", "exkl. MwSt.")), /VAT/);
});

test("Migrol: prices by station power, no blocking fee", () => {
  const [html, blog] = [file("migrol.html"), file("migrol-blog.html")];
  const t = parseMigrol(html, blog);
  assert.deepEqual(prices(t), { "migrol-adhoc": [0.38, 0.48, 0.55, 0.59], "migrol-account": [0.38, 0.48, 0.55, 0.59] });
  assert.deepEqual(t[0]!.versions[0]!.energy[1]!.power_kw, { over: 22, up_to: 64 });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "none" });
  assert.throws(() => parseMigrol(html.replace("64 kW", "100 kW"), blog), /prices/);
  assert.throws(() => parseMigrol(html, blog.replace("entfällt vollständig", "bleibt")), /blocking fee/);
});

test("Lidl: with and without the app", () => {
  const html = file("lidl.html");
  assert.deepEqual(prices(parseLidl(html)), { "lidl-plus": [0.26, 0.42], "lidl-adhoc": [0.5, 0.62] });
  assert.throws(() => parseLidl(html.replace("DC: 0.62 CHF", "DC: ab 0.62 CHF")), /Laden ohne App/);
});

test("SOCAR: own network only, range by location", () => {
  const html = file("socar.html");
  const t = parseSocar(html);
  assert.deepEqual(t[0]!.versions[0]!.energy, [{ price: 0.65, price_max: 0.75, precision: "range" }]);
  assert.throws(() => parseSocar(html.replace("CHF 0.00/Karte", "CHF 5.00/Karte")), /prices/);
});

test("AMAG: discount for the brands of the group", () => {
  const html = file("amag.html");
  const t = parseAmag(html);
  assert.deepEqual(prices(t), { "amag-chargeon": [0.56], "amag-chargeon-group": [0.28] });
  assert.equal(t[0]!.versions[0]!.valid_from, "2026-01-05");
  assert.equal(t[1]!.eligibility!.type, "vehicle");
  assert.throws(() => parseAmag(html.replace("January 5, 2026", "Januar 55, 2026")), /cannot read date/);
  assert.throws(() => parseAmag(html.replace("for all other vehicles", "for others")), /prices/);
});

test("IWB: prices and blocking fees by power", () => {
  const html = file("iwb.html");
  const t = parseIwb(html);
  assert.deepEqual(prices(t), { "iwb-adhoc": [0.48, 0.6, 0.64] });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.blocking_fee, { status: "applies", rules: [
    { current: "DC", power_kw: { up_to: 50 }, per_minute: 0.15, after_minutes: 150 },
    { current: "DC", power_kw: { over: 50, up_to: 150 }, per_minute: 0.25, after_minutes: 60 },
  ] });
  assert.throws(() => parseIwb(html.replace("AC 48 Rp. Keine", "AC 48 Rp. Nach 240 Minuten: 5 Rp. pro Minute")), /prices/);
  assert.throws(() => parseIwb(html.replace("inklusive MwSt.", "exklusive MwSt.")), /conditions/);
});

test("pv-strom.ch: Tesla and AGROLA, outdated overview needs review", () => {
  const html = file("pv-strom.html");
  const t = parseTesla(html, "2026-12-30");
  assert.deepEqual(prices(t), { "tesla-app": [0.4], "tesla-membership": [0.29] });
  assert.deepEqual(t.flatMap(maxima), [1.05, 0.69]);
  assert.deepEqual(t[1]!.versions[0]!.base_fee, { amount: 13.99, per: "month" });
  const agrola = parseAgrola(html, "2026-12-30")[0]!.versions[0]!;
  assert.deepEqual(agrola.energy, [{ price: 0.5, price_max: 0.65, precision: "range", current: "DC" }]);
  assert.partialDeepStrictEqual(agrola.blocking_fee, { rules: [{ per_minute: 0.15, after_minutes: 90 }] });
  assert.throws(() => parseTesla(html, "2027-03-15"), NeedsReview);
  assert.throws(() => parseAgrola(html, "2027-03-15"), NeedsReview);
  assert.throws(() => parseTesla(html.replace("Ohne Mitgliedschaft ca.", "Ohne Mitgliedschaft"), "2026-12-30"), /Tesla/);
  assert.throws(() => parseAgrola(html.replace("Agrola-App meist", "Agrola-App"), "2026-12-30"), /AGROLA/);
});
