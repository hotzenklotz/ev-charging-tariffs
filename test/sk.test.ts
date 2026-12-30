import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEjoin } from "../src/providers/sk/ejoin.ts";
import { parseMol, parseOmv, parseShell } from "../src/providers/sk/fuel.ts";
import { parseGreenway } from "../src/providers/sk/greenway.ts";
import { parseZseDrive } from "../src/providers/sk/zse-drive.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/sk/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));
const baseFees = (ts: ParsedTariff[]) => ts.map((t) => t.versions[0]!.base_fee?.amount);
const fees = (t: ParsedTariff) => {
  const fee = t.versions[0]!.blocking_fee;
  return "rules" in fee ? fee.rules.map((r) => [r.per_minute, r.after_minutes]) : fee.status;
};

test("ZSE Drive: prices from motor.sk, only while they belong to the current price list", () => {
  const [motor, official] = [file("motor.html"), file("zse-drive.html")];
  const t = parseZseDrive(motor, official, "2026-12-30");
  assert.deepEqual(prices(t), { "zse-drive-eco": [0.39, 0.49, 0.59], "zse-drive-guest": [0.49, 0.59, 0.69] });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!, { valid_from: "2026-12-01", source: { method: "third_party" } });
  assert.deepEqual(fees(t[0]!), [[0.05, 180], [0.05, 90], [0.05, 60]]);
  assert.throws(() => parseZseDrive(motor, official, "2027-01-01"), NeedsReview);
  assert.equal(parseZseDrive(motor.replace("od 1. 12. 2026", "od 1. 1. 2027"), official, "2027-01-01")[0]!.versions[0]!.valid_from, "2027-01-01");
  assert.throws(() => parseZseDrive(motor, official.replaceAll("Cenník služby", "Cena"), "2026-12-30"), /current price list/);
  assert.throws(() => parseZseDrive(motor.replace("(s DPH)", "(bez DPH)"), official, "2026-12-30"), /prices on motor\.sk/);
});

test("GreenWay: regular Slovak prices instead of the promotion", () => {
  const html = file("greenway.html");
  const t = parseGreenway(html);
  assert.deepEqual(prices(t), {
    "greenway-standard": [0.39, 0.59, 0.69], "greenway-smart": [0.29, 0.49, 0.59], "greenway-plus": [0.29, 0.42, 0.42],
    "greenway-max": [0.29, 0.4, 0.4], "greenway-premium": [0.29, 0.38, 0.38],
  });
  assert.deepEqual(baseFees(t), [undefined, 2.99, 9.9, 19.9, 56.9]);
  assert.deepEqual(t.map((x) => x.kind), ["registered", ...Array(4).fill("subscription")]);
  assert.deepEqual(fees(t[0]!), [[0.1, 180], [0.1, 90]]);
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.blocking_fee, { rules: [{ time: { from: "08:00", to: "20:00" } }, {}] });
  assert.match(t[4]!.versions[0]!.notes!, /includes 150 kWh.*reduced/);
  assert.doesNotMatch(t[0]!.versions[0]!.notes!, /includes/);
  assert.throws(() => parseGreenway(html.replace("viac ako 100 kW", "viac ako 150 kW")), /Ultra rýchle/);
  assert.throws(() => parseGreenway(html.replace("56,90 €", "od 56,90 €")), /Mesačný poplatok/);
  assert.throws(() => parseGreenway(html.replace("V ostatných hodinách", "Cez deň")), /free hours/);
});

test("ejoin: price for registered customers with effective date", () => {
  const html = file("ejoin.html");
  const t = parseEjoin(html);
  assert.deepEqual(prices(t), { "ejoin-registered": [0.28, 0.38] });
  assert.equal(t[0]!.versions[0]!.valid_from, "2026-11-01");
  assert.equal(fees(t[0]!), "unknown");
  assert.throws(() => parseEjoin(html.replace("<td>0 €</td>", "<td>2 €</td>")), /prices/);
  assert.throws(() => parseEjoin(html.replace("uplatňuje sa od", "platí do")), /effective date/);
});

test("OMV: prices per type of location", () => {
  const html = file("omv.html");
  const t = parseOmv(html);
  assert.deepEqual(prices(t), { "omv-flow": [0.44, 0.49], "omv-boost": [0.39, 0.44], "omv-adhoc": [0.54, 0.59] });
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[1]!.price_max), [0.59, 0.54, 0.69]);
  assert.deepEqual(baseFees(t), [undefined, 3.99, undefined]);
  assert.deepEqual(t.map((x) => x.kind), ["registered", "subscription", "adhoc"]);
  assert.deepEqual(fees(t[0]!), [[0.07, 120]]);
  assert.throws(() => parseOmv(html.replace("Destination", "HPC")), /price table/);
  assert.throws(() => parseOmv(html.replace("3,99 EUR/mesiac", "3,99 EUR/rok")), /Boost/);
});

test("MOL: prices with and without registration, usage fee", () => {
  const html = file("mol.html");
  const t = parseMol(html);
  assert.deepEqual(prices(t), { "mol-registered": [0.39, 0.54, 0.54], "mol-adhoc": [0.42, 0.59, 0.59] });
  assert.deepEqual(fees(t[0]!), [[0.01, 30]]);
  assert.throws(() => parseMol(html.replace("AŽ DO 99 KW", "AŽ DO 149 KW")), /columns/);
  assert.throws(() => parseMol(html.replace("<span>0,42</span>", "<span>od 0,42</span>")), /NEREGISTROVANÝ/);
});

test("Shell: one price, or a range if it differs between the locations", () => {
  const json = file("shell.json");
  assert.partialDeepStrictEqual(parseShell(json)[0]!.versions[0]!, { energy: [{ price: 0.63, precision: "exact", current: "DC" }] });
  assert.partialDeepStrictEqual(parseShell(json.replace("0,63 €", "0,59 €"))[0]!.versions[0]!, { energy: [{ price: 0.59, price_max: 0.63, precision: "range" }] });
  assert.throws(() => parseShell(json.replace("vrátane DPH", "bez DPH")), /columns/);
  assert.throws(() => parseShell(json.replace("0,63 €", "od 0,63 €")), /Poprad/);
  assert.throws(() => parseShell(json.replace("320", "22")), /fast charging/);
});
