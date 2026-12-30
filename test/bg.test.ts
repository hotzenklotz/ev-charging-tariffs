import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEldrive } from "../src/providers/bg/eldrive.ts";
import { parseElectrocharge } from "../src/providers/bg/electrocharge.ts";
import { parseFines } from "../src/providers/bg/fines.ts";
import { parseKaufland } from "../src/providers/bg/kaufland.ts";
import { parseOmv } from "../src/providers/bg/omv.ts";
import { parseWink } from "../src/providers/bg/wink.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30, without attributes. fines.json has 88 of 448 locations.
const file = (name: string) => readFileSync(new URL(`./fixtures/bg/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));

test("Eldrive: ad hoc and two plans, idle fee at some stations", () => {
  const [html, terms] = [file("eldrive.html"), file("eldrive-terms.html")];
  const t = parseEldrive(html, terms);
  assert.deepEqual(prices(t), { "eldrive-adhoc": [0.45, 0.5], "eldrive-smart": [0.33, 0.38], "eldrive-pro": [0.3, 0.3] });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee), [null, { amount: 4.6, per: "month" }, { amount: 9.71, per: "month" }]);
  assert.deepEqual(t[0]!.versions[0]!.energy[1], { price: 0.5, precision: "exact", current: "DC", power_kw: { at_least: 24, up_to: 500 } });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "possible", rules: ["AC", "DC"].map((current) =>
    ({ current, per_minute: 0.1, after_minutes: 15, after_charging: true, max: null })) });
  assert.throws(() => parseEldrive(html.replaceAll("включва ДДС", "не включва ДДС"), terms), /AC price/);
  assert.throws(() => parseEldrive(html.replace("€0.50", "0.98 лв."), terms), /DC price/);
  assert.throws(() => parseEldrive(html, terms.replace("рамките на 15", "рамките на 10")), /different grace periods/);
});

test("Fines: range over the locations of the public API", () => {
  const [json, terms] = [file("fines.json"), file("fines-terms.html")];
  const [t] = parseFines(json, terms, "2026-12-30");
  assert.deepEqual(t!.versions[0]!.energy, [
    { price: 0.22, price_max: 0.61, precision: "range", current: "AC" }, { price: 0.3, price_max: 0.55, precision: "range", current: "DC" },
  ]);
  assert.deepEqual(t!.versions[0]!.blocking_fee, { status: "possible", rules: [{ per_minute: 0.37, after_minutes: 5, after_charging: true, max: null }] });
  assert.match(t!.versions[0]!.notes!, /AC 0\.45, DC 0\.45 EUR/);
  assert.throws(() => parseFines(json, terms, "2027-01-14"), NeedsReview);
  assert.throws(() => parseFines(json.replace('"EUR"', '"BGN"'), terms, "2026-12-30"));
  assert.throws(() => parseFines(json.replaceAll("CCS Combo 2", "NACS"), terms, "2026-12-30"), /clear price/);
  assert.throws(() => parseFines(json, terms.replace("с включен данък", "без данък"), "2026-12-30"), /VAT/);
});

test("Wink: price list and prices of all stations", () => {
  const [html, stations] = [file("wink.html"), file("wink-stations.html")];
  const [t] = parseWink(html, stations);
  assert.deepEqual(t!.versions[0]!.energy, [
    { price: 0.41, price_max: 0.44, precision: "range", current: "AC", power_kw: { up_to: 22 } },
    { price: 0.49, precision: "exact", current: "DC", power_kw: { up_to: 50 } },
  ]);
  assert.throws(() => parseWink(html.replace("без първоначална такса", "с първоначална такса"), stations), /prices/);
  assert.throws(() => parseWink(html, stations.replace("0,44 €", "0,86 лв.")), /94 of 95 locations/);
});

test("Electrocharge: one price each for AC and DC", () => {
  const [html, terms] = [file("electrocharge.html"), file("electrocharge-terms.html")];
  const t = parseElectrocharge(html, terms);
  assert.deepEqual(prices(t), { "electrocharge-adhoc": [0.35, 0.39] });
  assert.match(t[0]!.versions[0]!.notes!, /from 10 minutes/);
  assert.throws(() => parseElectrocharge(html.replaceAll("ДДС", "ДДС отгоре"), terms), /prices/);
  assert.throws(() => parseElectrocharge(html.replaceAll("&euro;", "лв."), terms), /prices/);
  assert.throws(() => parseElectrocharge(html, terms.replace("такса престой", "такса")), /idle fee/);
});

test("OMV: three plans, fee after two hours", () => {
  const html = file("omv.html");
  const t = parseOmv(html);
  assert.deepEqual(prices(t), { "omv-boost": [0.29, 0.31], "omv-flow": [0.32, 0.35], "omv-adhoc": [0.37, 0.41] });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee), [{ amount: 3.99, per: "month" }, null, null]);
  assert.deepEqual(t.map((x) => x.versions[0]!.energy.map((e) => e.power_kw))[0], [{ below: 150 }, { at_least: 150 }]);
  assert.deepEqual(t[2]!.versions[0]!.blocking_fee, { status: "applies", rules: [{ per_minute: 0.07, after_minutes: 120, max: null }] });
  assert.throws(() => parseOmv(html.replace("с включен ДДС", "без ДДС")), /price table/);
  assert.throws(() => parseOmv(html.replace("eMotion Flow", "eMotion Go")), /eMotion Flow/);
});

test("Kaufland: euro price of the announcement, confirmed by GoElectric.bg", () => {
  const [html, check] = [file("kaufland.html"), file("goelectric.html")];
  const [t] = parseKaufland(html, check, "2026-12-30");
  assert.deepEqual(t!.versions[0]!.energy, [{ price: 0.35, precision: "exact" }]);
  assert.equal(t!.versions[0]!.valid_from, "2025-08-01");
  assert.throws(() => parseKaufland(html, check, "2027-02-09"), NeedsReview);
  assert.throws(() => parseKaufland(html, check.replace("0.35", "0.39"), "2026-12-30"), NeedsReview);
  assert.throws(() => parseKaufland(html.replace("12.09.2022", "12.01.2027"), check, "2026-12-30"), NeedsReview);
  assert.throws(() => parseKaufland(html.replaceAll(/\(0,35.{0,20}?\)/gs, ""), check, "2026-12-30"), /Kaufland: price/);
});
