import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inWindow, priceAt } from "../src/resolve.ts";
import { Dataset, EnergyPrice, isoDate, type ParsedTariff, type Tariff } from "../src/schema.ts";
import { parseAral } from "../src/providers/de/aral.ts";
import { parseBmw, parseElli } from "../src/providers/de/car-brands.ts";
import { parseKaufland } from "../src/providers/de/kaufland.ts";
import { mergeTariff } from "../src/merge.ts";

const timezone = "Europe/Berlin";

test("location and overnight time windows in Berlin time", () => {
  const md = "magdeburg-rothensee";
  const rule = (price: number, from: string, to: string): EnergyPrice =>
    ({ price, precision: "exact", location: { id: md, name: "Magdeburg" }, time: { from, to } });
  const t: Tariff = {
    id: "x", provider: "x", name: "X", kind: "registered", scope: "own_network",
    versions: [{
      valid_from: "2026-12-30", valid_from_basis: "observed", valid_until: null, base_fee: null,
      energy: [rule(0.2, "23:00", "09:00"), rule(0.36, "09:00", "23:00")],
      blocking_fee: { status: "unknown" }, source: { url: "https://example.com", method: "manual" },
    }],
  };
  const price = (at: string, locationId?: string) =>
    priceAt(t, { at: new Date(at), timezone, current: "DC", kw: 150, ...(locationId ? { locationId } : {}) })?.price;
  assert.equal(price("2027-01-10T22:59:00+01:00", md), 0.36);
  assert.equal(price("2027-01-10T23:00:00+01:00", md), 0.2);
  assert.equal(price("2027-01-11T08:59:00+01:00", md), 0.2);
  assert.equal(price("2027-01-11T09:00:00+01:00", md), 0.36);
  assert.equal(price("2027-07-10T21:00:00Z", md), 0.2); // daylight saving time: 23:00 in Berlin
  assert.equal(price("2027-01-10T12:00:00+01:00"), undefined); // no location: no price instead of a guess
});

test("Aral: power and effective date", () => {
  const html = readFileSync(new URL("./fixtures/de/aral.html", import.meta.url), "utf8");
  const t = mergeTariff(undefined, parseAral(html).find((p) => p.id === "aral-klassik")!, "2026-12-30");
  const price = (at: string, current: "AC" | "DC", kw: number) => priceAt(t, { at: new Date(at), timezone, current, kw })?.price;
  assert.equal(price("2026-12-31T23:59:00+01:00", "DC", 50), 0.52);
  assert.equal(price("2026-12-31T23:59:00+01:00", "DC", 150), 0.62);
  assert.equal(price("2027-01-01T00:00:00+01:00", "DC", 150), 0.59);
  assert.equal(price("2027-01-01T00:00:00+01:00", "AC", 11), 0.44);
});

test("roaming: a price for the network beats the general one, unknown networks have none", () => {
  const html = (name: string) => readFileSync(new URL(`./fixtures/de/${name}.html`, import.meta.url), "utf8");
  const price = (t: ParsedTariff, networkId?: string) =>
    priceAt(mergeTariff(undefined, t, "2026-12-30"), { at: new Date("2026-12-30T12:00:00+01:00"), timezone, current: "DC", kw: 150, ...(networkId ? { networkId } : {}) })?.price;
  const premium = parseElli(html("elli"))[3]!;
  assert.deepEqual([price(premium, "ionity"), price(premium, "elli-partner"), price(premium)], [0.48, 0.55, 0.69]);
  const active = parseBmw(html("adac"), "2026-12-30")[1]!;
  assert.deepEqual([price(active, "bmw-partner"), price(active, "aral"), price(active)], [0.49, undefined, undefined]);
});

test("Kaufland: 150 kW belongs to the upper tier", () => {
  const html = readFileSync(new URL("./fixtures/de/kaufland.html", import.meta.url), "utf8");
  const t = mergeTariff(undefined, parseKaufland(html)[1]!, "2026-12-30");
  const price = (kw: number) => priceAt(t, { at: new Date("2026-12-30T12:00:00+01:00"), timezone, current: "DC", kw })?.price;
  assert.deepEqual([50, 149, 150, 300].map(price), [0.55, 0.55, 0.78, 0.78]);
});

test("price_max is required for ranges only", () => {
  assert.throws(() => EnergyPrice.parse({ price: 0.4, precision: "range" }));
  assert.throws(() => EnergyPrice.parse({ price: 0.4, price_max: 0.5, precision: "exact" }));
  assert.throws(() => EnergyPrice.parse({ price: 0.5, price_max: 0.4, precision: "range" }));
});

test("impossible dates are rejected", () => {
  assert.throws(() => isoDate.parse("2027-02-30"));
  assert.throws(() => isoDate.parse("30.12.2026"));
});

test("weekday refers to the start of the window", () => {
  const friday = { from: "22:00", to: "06:00", days: [5] };
  assert.equal(inWindow(new Date("2027-01-02T05:00:00+01:00"), friday, timezone), true); // early Saturday
  assert.equal(inWindow(new Date("2027-01-01T05:00:00+01:00"), friday, timezone), false); // early Friday
  const night = { from: "22:00", to: "06:00" };
  assert.equal(inWindow(new Date("2027-01-01T22:30:00+01:00"), night, "Europe/London"), false); // 21:30 there
  assert.equal(inWindow(new Date("2027-01-01T21:30:00+01:00"), night, "Europe/Athens"), true); // 22:30 there
});

test("committed data matches the schema", () => {
  Dataset.parse(JSON.parse(readFileSync(new URL("../data/de.json", import.meta.url), "utf8")));
});
