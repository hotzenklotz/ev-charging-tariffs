import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseDaEmobil, parseOeamtc, parseOmv } from "../src/providers/at/networks.ts";
import { parseShell } from "../src/providers/at/shell.ts";
import { parseSmatrics } from "../src/providers/at/smatrics.ts";
import {
  parseBurgenlandEnergie, parseEnergieAg, parseEnergieSteiermark, parseEvn, parseIkb, parseKelag, parseLinzAg, parseSalzburgAg,
  parseTiwag, parseVkw, parseWienEnergie,
} from "../src/providers/at/utilities.ts";
import type { ParsedTariff } from "../src/schema.ts";

// Page excerpts from 2026-12-30, without attributes and scripts
const file = (name: string) => readFileSync(new URL(`./fixtures/at/${name}`, import.meta.url), "utf8");
const html = (name: string) => file(`${name}.html`);
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [t.id, t.versions[0]!.energy.map((e) => e.price)]));
const baseFees = (ts: ParsedTariff[]) => ts.map((t) => t.versions[0]!.base_fee?.amount ?? null);
/** [current, per minute, free minutes, maximum] */
const fees = (t: ParsedTariff | undefined) => {
  const fee = t!.versions[0]!.blocking_fee;
  return "rules" in fee ? fee.rules.map((r) => [r.current, r.per_minute, r.after_minutes, r.max]) : fee.status;
};
/** Fails if the text to replace is not in the excerpt, so that the case below tests what it claims. */
function change(text: string, from: string, to: string): string {
  assert.ok(text.includes(from), `"${from}" is not in the excerpt`);
  return text.replaceAll(from, to);
}

test("SMATRICS: own network without roaming, fee capped by hours", () => {
  const [cards, direct] = [html("smatrics"), html("smatrics-direct")];
  const t = parseSmatrics(cards, direct);
  assert.deepEqual(prices(t), {
    "smatrics-direct-simple": [0.55, 0.65], "smatrics-simple": [0.55, 0.65], "smatrics-roam": [0.55, 0.65], "smatrics-roam-plus": [0.5, 0.55],
  });
  assert.deepEqual(baseFees(t), [null, null, 4.9, 8.9]);
  assert.deepEqual(fees(t[0]), [["AC", 0.1, 480, 18], ["DC", 0.2, 60, 36]]);
  assert.deepEqual(fees(t[3]), [["AC", 0.1, 480, 18], ["DC", 0.2, 180, 36], ["DC", 0.2, 60, 36]]);
  assert.equal(t[3]!.versions[0]!.valid_from, "2024-10-08");
  assert.throws(() => parseSmatrics(change(cards, "0,65€", "ab 0,65€"), direct), /tariff Charge Simple/);
  assert.throws(() => parseSmatrics(cards, change(direct, "inkl. 20% Umsatzsteuer", "exkl. Umsatzsteuer")), /Direct Simple/);
});

test("Wien Energie: only the direct payment price is in the page", () => {
  const page = html("wien-energie");
  const t = parseWienEnergie(page);
  assert.deepEqual(prices(t), { "wien-energie-direct": [0.56, 0.56] });
  assert.equal(fees(t[0]), "unknown");
  assert.throws(() => parseWienEnergie(change(page, "EUR/kWh", "EUR/Minute")), /Direct Payment not found/);
});

test("EVN: own network, not the partner network", () => {
  const page = html("evn");
  const t = parseEvn(page);
  assert.deepEqual(prices(t), { "evn-drive-easy": [0.54, 0.54, 0.54], "evn-drive-smart": [0.45, 0.47, 0.49] });
  assert.deepEqual(baseFees(t), [null, 4.95]);
  assert.throws(() => parseEvn(change(page, "Alle Preise inkl.", "Alle Preise exkl.")), /VAT/);
  assert.throws(() => parseEvn(change(page, "Grundgebühr 4,95", "Grundgebühr ab 4,95")), /tariff Smart/);
});

test("Kelag: base fee without electricity contract, session fee only for eStart", () => {
  const page = html("kelag");
  const t = parseKelag(page);
  assert.deepEqual(prices(t), { "kelag-direct": [0.6, 0.67], "kelag-estart": [0.5, 0.6], "kelag-eplus": [0.45, 0.55], "kelag-emax": [0.4, 0.5] });
  assert.deepEqual(baseFees(t), [null, 1.98, 9.98, 19.98]);
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[0]!.session_fee), [undefined, 0.99, undefined, undefined]);
  assert.throws(() => parseKelag(change(page, "inkl. 20 % USt", "exkl. USt")), /VAT/);
  assert.throws(() => parseKelag(change(page, "ct/kWh", "ct/min")), /tariff/);
});

test("Energie AG: both tariffs with blocking fee", () => {
  const page = html("energie-ag");
  const t = parseEnergieAg(page);
  assert.deepEqual(prices(t), { "energie-ag-mobil": [0.54, 0.65], "energie-ag-mobil-plus": [0.49, 0.6] });
  assert.deepEqual(baseFees(t), [null, 6]);
  assert.deepEqual(fees(t[0]), [["AC", 0.1, 240, null], ["DC", 0.1, 60, null]]);
  assert.match(t[1]!.versions[0]!.notes!, /3,00 €/);
  assert.throws(() => parseEnergieAg(change(page, "BRUTTO", "NETTO")), /tariff Energie Mobil/);
});

test("Energie Steiermark: regular base fee despite the promotion", () => {
  const page = html("energie-steiermark");
  const t = parseEnergieSteiermark(page);
  assert.deepEqual(prices(t), {
    "energie-steiermark-s": [0.45, 0.58], "energie-steiermark-m": [0.419, 0.539], "energie-steiermark-l": [0.383, 0.493],
  });
  assert.deepEqual(baseFees(t), [null, 6.99, 19.99]);
  assert.deepEqual(fees(t[0]), [["AC", 0.035, 60, null], ["DC", 0.12, 30, null]]);
  assert.match(t[0]!.versions[0]!.notes!, /3,90 € per month/);
  assert.match(t[1]!.versions[0]!.notes!, /2026/);
  const later = parseEnergieSteiermark(change(page, "Keine Grundgebühr bis Jahresende 2026", ""));
  assert.equal(later[1]!.versions[0]!.notes, undefined);
  assert.throws(() => parseEnergieSteiermark(change(page, "Bruttopreise", "Nettopreise")), /infrastructure fee/);
  assert.throws(() => parseEnergieSteiermark(change(page, "E-Steiermark Ladestellennetz", "Ladestellennetz")), /tariff S/);
});

test("Salzburg AG: tariffs and idle fee by power", () => {
  const page = html("salzburg-ag");
  const t = parseSalzburgAg(page);
  assert.deepEqual(prices(t), { "salzburg-ag-easy": [0.5, 0.58], "salzburg-ag-pro": [0.45, 0.52] });
  assert.deepEqual(baseFees(t), [null, 4.99]);
  assert.deepEqual(fees(t[0]), [["AC", 0.15, 360, 24], ["DC", 0.12, 120, 24], ["DC", 0.1, 60, 24]]);
  assert.throws(() => parseSalzburgAg(change(page, "Monatliche Grundgebühr", "Jährliche Grundgebühr")), /tariffs/);
  assert.throws(() => parseSalzburgAg(change(page, "Deckelung", "")), /idle fee/);
});

test("LINZ AG: cents in superscript, separate fee for ad hoc", () => {
  const [cards, direct] = [html("linz-ag"), html("linz-ag-direct")];
  const t = parseLinzAg(cards, direct);
  assert.deepEqual(prices(t), {
    "linz-ag-adhoc": [0.62, 0.72, 0.89], "linz-ag-easy-power": [0.54, 0.64, 0.89],
    "linz-ag-more-power": [0.39, 0.49, 0.74], "linz-ag-partner": [0.51, 0.61, 0.86],
  });
  assert.deepEqual(baseFees(t), [null, null, 7.5, null]);
  assert.deepEqual(fees(t[0]), [["AC", 0.12, 180, null], ["DC", 0.12, 60, null]]);
  assert.deepEqual(fees(t[1]), [["AC", 0.12, 240, null], ["DC", 0.12, 90, null]]);
  assert.equal(t[0]!.versions[0]!.valid_from, "2026-11-01");
  assert.throws(() => parseLinzAg(change(cards, "ab 201 kW", "ab 301 kW"), direct), /EASY POWER/);
  assert.throws(() => parseLinzAg(cards, change(direct, "EUR / kWh", "EUR / Minute")), /ad hoc/);
});

test("TIWAG: fee per minute for DC only", () => {
  const page = html("tiwag");
  const t = parseTiwag(page);
  assert.deepEqual(prices(t), { "tiwag-mobil": [0.36, 0.56] });
  assert.deepEqual(fees(t[0]), [["DC", 0.1, 60, 30]]);
  assert.throws(() => parseTiwag(change(page, "ausschließlich an Ladesystemen von TIWAG", "an Ladesystemen")), /tariff/);
});

test("IKB: stations of e-laden Tirol, AC fee only during the day", () => {
  const page = html("ikb");
  const t = parseIkb(page);
  assert.deepEqual(prices(t), { "ikb-e-laden": [0.39, 0.54] });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.blocking_fee, { status: "applies", rules: [
    { current: "AC", per_minute: 0.06, after_minutes: 180, time: { from: "09:00", to: "19:00" } }, { current: "DC", per_minute: 0.12, after_minutes: 60 },
  ] });
  assert.throws(() => parseIkb(change(page, "e-laden Tirol Ladestationen", "alle Ladestationen")), /tariff/);
});

test("vkw: regular price instead of the temporary discount", () => {
  const page = html("vkw");
  const t = parseVkw(page);
  assert.deepEqual(prices(t), { "vkw-public": [0.52, 0.55] });
  assert.deepEqual(fees(t[0]), [["AC", 0.1, 240, null], ["DC", 0.1, 45, null]]);
  assert.match(t[0]!.versions[0]!.notes!, /2027-03-31/);
  assert.throws(() => parseVkw(change(page, "0,448", "0,440")), /does not add up/);
  assert.throws(() => parseVkw(change(page, "inklusive 20 % Umsatzsteuer", "exklusive Umsatzsteuer")), /conditions/);
});

test("Burgenland Energie: price per kWh, not per minute", () => {
  const page = html("burgenland-energie");
  const t = parseBurgenlandEnergie(page);
  assert.deepEqual(prices(t), { "burgenland-energie-card": [0.38, 0.53] });
  assert.deepEqual(fees(t[0]), [["AC", 0.15, 240, 48], ["DC", 0.15, 60, 48]]);
  assert.partialDeepStrictEqual(t[0]!.versions[0]!.blocking_fee, { rules: [{ time: { from: "08:00", to: "22:00" } }, {}] });
  assert.throws(() => parseBurgenlandEnergie(change(page, "Preise nach geladenen kWh", "Preise nach Minuten")), /tariff/);
});

test("OMV eMotion: four tariffs from the overview", () => {
  const page = html("omv");
  const t = parseOmv(page);
  assert.deepEqual(prices(t), {
    "omv-adhoc": [0.69, 0.69], "omv-premium": [0.56, 0.65], "omv-premium-plus": [0.52, 0.59], "omv-pro": [0.39, 0.45],
  });
  assert.deepEqual(baseFees(t), [null, null, 3.99, 14.99]);
  assert.deepEqual(fees(t[0]), [["AC", 0.07, 480, null], ["DC", 0.07, 120, null]]);
  assert.throws(() => parseOmv(change(page, "0,56 €/kWh", "ab 0,56 €/kWh")), /tariff Premium/);
  assert.throws(() => parseOmv(change(page, "HPC 150-400kW", "HPC")), /table/);
});

test("Shell: ad hoc, Basic with transaction fee, e-Deal", () => {
  const [json, deal] = [file("shell.json"), file("shell-e-deal.json")];
  const t = parseShell(json, deal);
  assert.deepEqual(prices(t), { "shell-adhoc": [0.54, 0.79], "shell-basic": [0.54, 0.69], "shell-e-deal": [0.43, 0.55] });
  assert.deepEqual(baseFees(t), [null, null, 9.9]);
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[0]!.session_fee), [undefined, 0.35, undefined]);
  assert.throws(() => parseShell(change(json, "Zahlungsterminal", "Terminal"), deal), /ad hoc price/);
  assert.throws(() => parseShell(json, change(deal, "Keine Transaktionsgebühr", "")), /e-Deal/);
});

test("ÖAMTC: own network and direct payment", () => {
  const page = html("oeamtc");
  const t = parseOeamtc(page);
  assert.deepEqual(prices(t), { "oeamtc-direct": [0.49, 0.59, 0.69], "oeamtc-epower": [0.44, 0.54, 0.64] });
  assert.equal(fees(t[0]), "unknown");
  assert.deepEqual(fees(t[1]), [["AC", 0.1, 240, null], ["DC", 0.1, 120, null]]);
  assert.throws(() => parseOeamtc(change(page, "ÖAMTC Ladenetz", "Ladenetz")), /tariff/);
  assert.throws(() => parseOeamtc(change(page, "0,49 € / kWh", "ab 0,49 € / kWh")), /Direct Payment/);
});

test("da emobil: own network with the date of the page", () => {
  const page = html("da-emobil");
  const t = parseDaEmobil(page);
  assert.deepEqual(prices(t), { "da-emobil": [0.49, 0.59] });
  assert.deepEqual(fees(t[0]), [["AC", 0.06, 720, null], ["DC", 0.12, 180, null]]);
  assert.match(t[0]!.versions[0]!.notes!, /05\/2025/);
  assert.throws(() => parseDaEmobil(change(page, "emobil-Eigennetz", "emobil-Netz")), /own network/);
});
