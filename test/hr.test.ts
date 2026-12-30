import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { croatianDate } from "../src/providers/hr/common.ts";
import { parseElectrip } from "../src/providers/hr/electrip.ts";
import { parseElen, priceLists } from "../src/providers/hr/elen.ts";
import { listUrl, parseEleport } from "../src/providers/hr/eleport.ts";
import { parseGreenway } from "../src/providers/hr/greenway.ts";
import { latestList, parseHrvatskiTelekom } from "../src/providers/hr/hrvatski-telekom.ts";
import { parseLidl } from "../src/providers/hr/lidl.ts";
import { parseMol } from "../src/providers/hr/mol.ts";
import { parsePetrol } from "../src/providers/hr/petrol.ts";
import type { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/hr/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) =>
  Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price_max ? [e.price, e.price_max] : e.price)]));
const fees = (t: ParsedTariff) => {
  const fee = t.versions[0]!.blocking_fee;
  return "rules" in fee ? fee.rules.map((r) => [r.per_minute, r.after_minutes]) : fee.status;
};

test("Croatian dates", () => {
  assert.equal(croatianDate("1.4.2025"), "2025-04-01");
  assert.equal(croatianDate("1. studenoga 2025"), "2025-11-01");
  assert.throws(() => croatianDate("1. november 2025"), /Cannot read date/);
});

test("HEP ELEN: files linked on the page with their effective dates", () => {
  const html = file("elen.html");
  const lists = priceLists(html);
  assert.equal(lists.registered.valid_from, "2025-04-01");
  assert.match(lists.registered.url, /USLUGE_1_20261117_0000\.csv$/);
  assert.equal(lists.adhoc.valid_from, "2026-11-30");
  assert.match(lists.adhoc.url, /DIREKTNO_PLACANJE_1_20261130_0000\.csv$/);
  assert.throws(() => priceLists(html.replaceAll("(CSV)", "(XLS)")), /not found unambiguously/);
});

test("HEP ELEN: range between other roads and motorways", () => {
  const [registered, adhoc] = [file("elen-registered.csv"), file("elen-adhoc.csv")];
  const t = [parseElen(registered, "registered", "2025-04-01"), parseElen(adhoc, "adhoc", "2026-11-30")];
  assert.deepEqual(prices(t), {
    "elen-registered": [[0.35, 0.42], [0.45, 0.57], 0.78], "elen-adhoc": [[0.37, 0.44], [0.48, 0.6], 0.82],
  });
  for (const x of t) assert.deepEqual(fees(x), [[0.14, 180], [0.14, 60], [0.14, 45]]);
  assert.match(t[0]!.versions[0]!.notes!, /elsewhere it is 0\.06 €/);
  assert.throws(() => parseElen(adhoc, "registered", "2025-04-01"), /not found unambiguously/);
  assert.throws(() => parseElen(registered.replace("s PDV-om", "bez PDV-a"), "registered", "2025-04-01"), /columns/);
  assert.throws(() => parseElen(registered.replace("0,35;NE", "0,35;DA"), "registered", "2025-04-01"), /special price/);
  assert.throws(() => parseElen(`${registered.trim()}\r\nNova usluga;kWh;0,50;NE;;0,50;10.09.2026.`, "registered", "2025-04-01"), /number of prices/);
});

test("Petrol: own network only, fee per minute with its hours", () => {
  const html = file("petrol.html");
  const t = parsePetrol(html);
  assert.deepEqual(prices(t), { "petrol-registered": [0.37, 0.47, 0.66], "petrol-adhoc": [0.41, 0.51, 0.73] });
  assert.equal(t[0]!.versions[0]!.valid_from, "2025-11-01");
  assert.deepEqual(fees(t[0]!), [[0.04, 180], [0.08, 60], [0.15, 40]]);
  const fee = t[0]!.versions[0]!.blocking_fee;
  assert.deepEqual("rules" in fee && fee.rules.map((r) => r.time), [{ from: "07:00", to: "20:00" }, undefined, undefined]);
  assert.throws(() => parsePetrol(html.replace("iznad 50,01 kW", "iznad 100 kW")), /columns/);
  assert.throws(() => parsePetrol(html.replace("0,66 €/kWh", "od 0,66 €/kWh")), /Registrirani/);
  assert.throws(() => parsePetrol(html.replace("uključuju PDV", "ne uključuju PDV")), /VAT/);
});

test("Hrvatski Telekom: newest price list, range of its own section", () => {
  const html = file("hrvatski-telekom.html");
  assert.match(latestList(html, "2026-12-30"), /%20espots%20usluge%20punjenja%20EV_v3_20261207_1100\.csv$/);
  assert.match(latestList(html, "2026-12-01"), /_v2_20261124_1100\.csv$/);
  assert.throws(() => latestList(html, "2026-01-01"), /price list not found/);
  const csv = file("hrvatski-telekom.csv");
  const t = parseHrvatskiTelekom(csv);
  assert.deepEqual(prices(t), { "hrvatski-telekom-espots": [[0.21, 0.8], [0.31, 0.8]] });
  assert.equal(fees(t[0]!), "unknown");
  assert.throws(() => parseHrvatskiTelekom(csv.replace(";kWh;", ";minuta;")), /unexpected unit/);
  assert.throws(() => parseHrvatskiTelekom(csv.replace("(s PDV-om)", "(bez PDV-a)")), /columns/);
  assert.throws(() => parseHrvatskiTelekom(csv.replace("Punionice drugih pružatelja usluge", "Roaming")), /not found/);
});

test("Electrip: prices for registered customers and guests", () => {
  const html = file("electrip.html");
  const t = parseElectrip(html);
  assert.deepEqual(prices(t), { "electrip-registered": [0.41, 0.49, 0.62], "electrip-adhoc": [0.41, 0.49, 0.62] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [undefined, { up_to: 60 }, { over: 60 }]);
  assert.throws(() => parseElectrip(html.replace("uključen PDV", "nije uključen PDV")), /prices/);
  assert.throws(() => parseElectrip(html.replace("DC punjač snage", "DC punjač")), /power/);
});

test("Eleport: page has to match the Croatian price list", () => {
  const [html, csv] = [file("eleport.html"), file("eleport.csv")];
  assert.match(listUrl(html), /_001_20261117_0800\.csv$/);
  const t = parseEleport(html, csv);
  assert.deepEqual(prices(t), { "eleport-app": [0.34, 0.53], "eleport-adhoc": [0.34, 0.56] });
  assert.throws(() => listUrl(html.replaceAll("19147587778", "1")), /not found/);
  assert.throws(() => parseEleport(html, csv.replace("0.53;", "0.55;")), /different prices/);
  assert.throws(() => parseEleport(html, csv.replace("s PDV-om", "bez PDV-a")), /not found/);
  assert.throws(() => parseEleport(html.replace("PDV uključen", "PDV nije uključen"), csv), /prices/);
});

test("GreenWay: Croatian prices, blocking fee for AC only during the day", () => {
  const html = file("greenway.html");
  const t = parseGreenway(html);
  assert.deepEqual(prices(t), { "greenway-standard": [0.39, 0.59], "greenway-adhoc": [0.41, 0.61] });
  assert.deepEqual(fees(t[0]!), [[0.1, 180], [0.1, 90]]);
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.blocking_fee, { rules: [{ time: { from: "07:00", to: "21:00" } }, {}] });
  const promo = parseGreenway(html.replace("0,59 €", "<del>0,59 €</del> 0,49 €"));
  assert.deepEqual(prices(promo)["greenway-standard"], [0.39, 0.59]);
  assert.match(promo[0]!.versions[0]!.notes!, /reduced/);
  assert.throws(() => parseGreenway(html.replace("0,61 €", "od 0,61 €")), /Jednokratno/);
  assert.throws(() => parseGreenway(html.replace("U drugim satima", "Danju")), /hours/);
});

test("MOL Plugee: prices with usage fee", () => {
  const html = file("mol.html");
  const t = parseMol(html);
  assert.deepEqual(prices(t), { "mol-registered": [0.45, 0.66, 0.66], "mol-adhoc": [0.55, 0.76, 0.76] });
  assert.deepEqual(fees(t[0]!), [[0.01, 30]]);
  assert.throws(() => parseMol(html.replace("do 99 kW", "do 149 kW")), /columns/);
  assert.throws(() => parseMol(html.replace("0.45", "od 0.45")), /REGISTRIRANI/);
});

test("Lidl: with and without Lidl Plus", () => {
  const html = file("lidl.html");
  const t = parseLidl(html);
  assert.deepEqual(prices(t), { "lidl-plus": [0.35, 0.45], "lidl-adhoc": [0.4, 0.6] });
  assert.throws(() => parseLidl(html.replace("DC: 0,45", "DC: 0,49")), /different prices/);
  assert.throws(() => parseLidl(html.replace("0,60 €/kWh", "0,60 €/min")), /price table/);
});
