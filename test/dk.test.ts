import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fdmAdhoc, fdmEmbeds, parseInfogram, parseTesla } from "../src/providers/dk/fdm.ts";
import { parseCircleK, parseOk, parseQ8, parseUnoX } from "../src/providers/dk/fuel.ts";
import { parseEviny, parseRecharge } from "../src/providers/dk/nordic.ts";
import { parseNorlys } from "../src/providers/dk/norlys.ts";
import { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const today = "2026-12-30";
const html = (name: string) => readFileSync(new URL(`./fixtures/dk/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) =>
  Object.fromEntries(ts.map((t) => [ParsedTariff.parse(t).id, t.versions[0]!.energy.map((e) => e.price_max ? [e.price, e.price_max] : e.price)]));

test("FDM: list prices from the embedded table", () => {
  assert.deepEqual(fdmEmbeds(html("fdm")), ["https://e.infogram.com/_/oFQkwCuRNTdn8fQYCX8O", "https://e.infogram.com/_/YeI6SMkNy4ZvrYIuNr1e"]);
  assert.throws(() => fdmEmbeds(html("fdm").replace("uden abonnement", "med abonnement")), /description/);

  const rows = parseInfogram(html("fdm-list"), "Listen er opdateret den", today);
  const price = (label: string) => prices([fdmAdhoc(rows, "x", label)])["x-adhoc"];
  assert.deepEqual(["Clever", "Norlys", "E.ON Drive", "Q8", "Shell/DCC", "Zapp/NRGi"].map(price), [[[4.69, 6.5]], [4.69], [4.99], [4.99], [4.99], [[2, 4.3]]]);
  assert.throws(() => price("PowerGo*"), /No unambiguous/); // dynamic prices, listed as 0
  assert.throws(() => price("Spirii"), /not found/);
});

test("FDM: outdated or undated tables are rejected", () => {
  const list = html("fdm-list");
  assert.throws(() => parseInfogram(list, "Listen er opdateret den", "2027-02-13"), NeedsReview);
  assert.throws(() => parseInfogram(list.replace("29. december 2026", "i dag"), "Listen er opdateret den", today), /date/);
  assert.throws(() => parseInfogram("<html></html>", "Listen er opdateret den", today), /data of the table/);
});

test("Tesla: range over all Danish stations", () => {
  const rows = parseInfogram(html("fdm-tesla"), "Tesla Supercharger priser pr.", today);
  assert.deepEqual(prices(parseTesla(rows)), { "tesla-driver": [[1.6, 2.6]], "tesla-adhoc": [[2.1, 3.6]] });
  assert.throws(() => parseTesla([["", "Tesla-ejere", "Ad hoc"], ...rows.slice(1)]), /not found/);
  assert.throws(() => parseTesla([...rows, ["Ny station", "", ""]]), /No unambiguous/);
});

test("Norlys: from prices and discount plans", () => {
  const [p, plans] = [html("norlys-prices"), html("norlys-plans")];
  const t = parseNorlys(p, plans);
  assert.deepEqual(prices(t), { "norlys-app": [3.19, 3.49], "norlys-basis": [2.87, 3.14], "norlys-plus": [2.55, 2.79] });
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee?.amount), [undefined, 19, 59]);
  assert.ok(t.every((x) => x.versions[0]!.energy.every((e) => e.precision === "from")));
  assert.throws(() => parseNorlys(p.replace("fra 3,49 kr./kWh", "fra 3,49 kr./min"), plans), /prices not found/);
  assert.throws(() => parseNorlys(p, plans.replace("Oplad Ude Plus koster", "Oplad Ude Plus fra")), /base fee/);
  assert.throws(() => parseNorlys(p, plans.replace("20% rabat", "Ekstra rabat")), /discount/);
});

test("OK: prices by power", () => {
  const t = parseOk(html("ok"));
  assert.deepEqual(prices(t), { "ok-adhoc": [4.59, 4.79, 4.99] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 22 }, { over: 22, below: 100 }, { at_least: 100 }]);
  assert.throws(() => parseOk(html("ok").replaceAll("100+ kW", "150+ kW")), /Lynlader/);
  assert.throws(() => parseOk(html("ok").replace("inkl. moms", "ekskl. moms")), /VAT/);
});

test("Circle K: price of the day", () => {
  assert.deepEqual(prices(parseCircleK(html("circlek"), today)), { "circlek-adhoc": [4.69] });
  assert.throws(() => parseCircleK(html("circlek"), "2027-01-14"), NeedsReview);
  assert.throws(() => parseCircleK(html("circlek").replace("inkl. moms:", "ekskl. moms:"), today), /not found/);
});

test("Q8: app prices for 22 kW", () => {
  assert.deepEqual(prices(parseQ8(html("q8"))), { "q8-app": [3.75], "q8-app-guest": [3.75] });
  assert.throws(() => parseQ8(html("q8").replace("Pris på 22kW", "Pris på 50kW")), /not found/);
});

test("Uno-X: list price and card price", () => {
  assert.deepEqual(prices(parseUnoX(html("unox"))), { "unox-adhoc": [4.69], "unox-privatkort": [4.49] });
  assert.throws(() => parseUnoX(html("unox").replace("uanset om", "hvis")), /not found/);
});

test("Recharge and Eviny: prices for Denmark", () => {
  assert.deepEqual(prices(parseRecharge(html("recharge"))), { "recharge-adhoc": [3.99, 4.29, 4.29] });
  assert.throws(() => parseRecharge(html("recharge").replace("op til 50 kW", "op til 100 kW")), /not found/);
  assert.deepEqual(prices(parseEviny(html("eviny"))), { "eviny-adhoc": [3.69, 4.79] });
  assert.throws(() => parseEviny(html("eviny").replace("i Danmark", "i Sverige")), /not found/);
});
