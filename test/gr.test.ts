import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { parseAthensCharge } from "../src/providers/gr/athenscharge.ts";
import { parseChargespot } from "../src/providers/gr/chargespot.ts";
import { parseElectrip } from "../src/providers/gr/electrip.ts";
import { parseIncharge } from "../src/providers/gr/incharge.ts";
import { articleText, networks, parseBlink, parseJoltie, parseNetwork } from "../src/providers/gr/press.ts";
import { parseRegister, registerPrices, unzip } from "../src/providers/gr/register.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/gr/${name}`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));
const today = "2026-12-30";

test("incharge: three plans with night discount and motorway price", () => {
  const html = file("incharge.html");
  const t = parseIncharge(html);
  assert.deepEqual(prices(t), {
    "nrg-incharge-adhoc": [0.45, 0.36, 0.57], "nrg-incharge-member": [0.4, 0.32, 0.52], "nrg-incharge-premium": [0.37, 0.296, 0.49],
  });
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[2]!.price_max), [0.67, 0.62, 0.59]);
  assert.deepEqual(t[0]!.versions[0]!.energy[1]!.time, { from: "21:00", to: "09:00" });
  assert.deepEqual(t[2]!.versions[0]!.base_fee, { amount: 50, per: "year" });
  assert.match(t[2]!.versions[0]!.notes!, /first year costs 25€/);
  assert.throws(() => parseIncharge(html.replace("συμπεριλαμβανομένου", "χωρίς")), /VAT/);
  assert.throws(() => parseIncharge(html.replace("με εξαίρεση τα ξενοδοχεία", "")), /night discount/);
  assert.throws(() => parseIncharge(html.replace("€ 0,52", "από € 0,52")), /prices/);
});

test("Chargespot: price table with power classes and effective date", () => {
  const json = file("chargespot.json");
  const t = parseChargespot(json);
  assert.deepEqual(prices(t), { "chargespot-registered": [0.4, 0.45, 0.53, 0.58], "chargespot-adhoc": [0.47, 0.52, 0.6, 0.65] });
  assert.equal(t[0]!.versions[0]!.valid_from, "2026-12-15");
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [undefined, { up_to: 40 }, { at_least: 50, up_to: 120 }, { at_least: 150 }]);
  assert.throws(() => parseChargespot(json.replace("συμπεριλαμβανομένου", "χωρίς")), /VAT/);
  assert.throws(() => parseChargespot(json.replace("<th>Εγγεγραμμένοι", "<th>Νέοι")), /unknown format/);
  assert.throws(() => parseChargespot(json.replace("DC >=150kW", "HPC")), /power class/);
});

test("Electrip: registered and guest prices, higher at motorways and ports", () => {
  const html = file("electrip.html");
  const t = parseElectrip(html);
  assert.deepEqual(prices(t), { "electrip-registered": [0.37, 0.47, 0.54], "electrip-adhoc": [0.47, 0.57, 0.64] });
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[2]!.price_max), [0.6, 0.68]);
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [undefined, { up_to: 60 }, { over: 60 }]);
  assert.throws(() => parseElectrip(html.replace("περιλαμβάνουν ΦΠΑ", "δεν περιλαμβάνουν ΦΠΑ")), /prices/);
  assert.throws(() => parseElectrip(html.replace("στην Ελλάδα", "στην Ιταλία")), /prices/);
});

test("AthensCharge: one price for everyone, no blocking fee", () => {
  const html = file("athenscharge.html");
  const t = parseAthensCharge(html);
  assert.deepEqual(prices(t), { "athenscharge-registered": [0.37], "athenscharge-adhoc": [0.37] });
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "none" });
  assert.throws(() => parseAthensCharge(html.replace("με τον ΦΠΑ", "συν ΦΠΑ")), /price/);
  assert.throws(() => parseAthensCharge(html.replace("ακριβώς η ίδια", "υψηλότερη")), /guests/);
});

const [stations, dynamic] = [file("register-static.json"), file("register-dynamic.json")];
const register = parseRegister(stations, dynamic);
const article = articleText(file("gocar.html"), today);

test("DEI blue: ad hoc prices from the register, member prices confirmed by it", () => {
  const t = parseNetwork(networks.deiBlue, register, article, today);
  assert.deepEqual(prices(t), { "dei-blue-registered": [0.4, 0.52, 0.59], "dei-blue-adhoc": [0.45, 0.57, 0.64] });
  assert.match(t[1]!.versions[0]!.notes!, /DC below 150 kW: the register lists 0\.57 and 0\.64/);
  // Without a matching statement in the article it remains open which of the two prices applies.
  const other = parseNetwork(networks.deiBlue, register, article.replace("0,52 €/kWh στους DC ταχυφορτιστές κάτω των 150", "0,50 €/kWh στους DC ταχυφορτιστές κάτω των 150"), today);
  assert.partialDeepStrictEqual(other[1]!.versions[0]!.energy[1]!, { price: 0.57, price_max: 0.64, precision: "range" });
  assert.deepEqual(prices(other)["dei-blue-registered"], [0.4, 0.59]);
  assert.throws(() => parseNetwork(networks.deiBlue, register, article.replace("0,05 €/kWh ακριβότερες", "0,10 €/kWh ακριβότερες"), today), NeedsReview);
  assert.throws(() => parseNetwork(networks.deiBlue, register, article.replace("όλες οι τιμές", "οι τιμές"), today), /dei-blue/);
});

test("EKO: member price that contradicts the register is left out", () => {
  const t = parseNetwork(networks.eko, register, article, today);
  assert.deepEqual(prices(t), { "eko-registered": [0.4, 0.45, 0.55, 0.6], "eko-adhoc": [0.45, 0.5, 0.56, 0.6, 0.65] });
  assert.match(t[0]!.versions[0]!.notes!, /DC from 50 up to 150 kW: left out/);
});

test("register: outdated, missing and composite prices are rejected", () => {
  const ac = [{ current: "AC" as const }];
  assert.deepEqual(registerPrices(register, "PPC", ac, today), [[0.45]]); // 0.44 with reduced VAT is rare
  assert.throws(() => registerPrices(register, "PPC", ac, "2027-01-20"), NeedsReview);
  assert.throws(() => registerPrices(register, "XXX", ac, today), /no stations/);
  assert.throws(() => registerPrices(register, "HEC", [{ current: "DC", power_kw: { over: 900 } }], today), /too few prices/);
  assert.throws(() => registerPrices(parseRegister(stations, dynamic.replaceAll('"vat": "6"', '"vat": null')), "PPC", ac, today), /too few prices/);
  assert.throws(() => registerPrices(parseRegister(stations, dynamic.replaceAll("AD_HOC_PAYMENT", "REGULAR")), "PPC", ac, today), /too few prices/);
  const withFee = dynamic.replaceAll('{"type": "ENERGY"', '{"type": "FLAT", "price": "1"}, {"type": "ENERGY"');
  assert.throws(() => registerPrices(parseRegister(stations, withFee), "PPC", ac, today), /too few prices/);
});

test("register: reads a zip archive with one file", () => {
  const data = deflateRawSync("{}"), name = Buffer.from("a.json");
  const local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt16LE(name.length, 26);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + name.length + data.length, 16);
  const zip = Buffer.concat([local, name, data, central, end]);
  assert.equal(unzip(zip), "{}");
  assert.throws(() => unzip(Buffer.from("<html>")), /zip/);
});

test("Blink and Joltie: prices from the article, which must be recent", () => {
  assert.deepEqual(prices(parseBlink(article)), { "blink-registered": [0.43, 0.52], "blink-adhoc": [0.53, 0.63] });
  assert.deepEqual(prices(parseJoltie(article)), { "joltie-app": [0.42, 0.53] });
  assert.throws(() => parseBlink(article.replace("Για όσους κάνουν εγγραφή", "Για συνδρομητές")), /Blink/);
  assert.throws(() => parseJoltie(article.replace("της Joltie χρεώνει", "της Joltie χρεώνει από")), /Joltie/);
  assert.throws(() => articleText(file("gocar.html"), "2027-03-05"), NeedsReview);
});
