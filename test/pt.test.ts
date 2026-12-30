import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import tls from "node:tls";
import { parseAtlante } from "../src/providers/pt/atlante.ts";
import { addIntermediates } from "../src/providers/pt/certificates.ts";
import { portugueseDate } from "../src/providers/pt/common.ts";
import { parseContinente } from "../src/providers/pt/continente.ts";
import { parseEdpUve } from "../src/providers/pt/edp.ts";
import { parseEnable } from "../src/providers/pt/enable.ts";
import { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const file = (name: string) => readFileSync(new URL(`./fixtures/pt/${name}.html`, import.meta.url), "utf8");
const prices = (ts: ParsedTariff[]) => Object.fromEntries(ts.map((t) => [ParsedTariff.parse(t).id, t.versions[0]!.energy.map((e) => e.price)]));
/** Replaces text that must exist, so that a test cannot pass by accident. */
const change = (text: string, from: string, to: string) => {
  assert.ok(text.includes(from), from);
  return text.replaceAll(from, to);
};

test("Atlante: ad hoc prices, single price only from its published date", () => {
  const [html, app] = [file("atlante"), file("atlante-app")];
  assert.deepEqual(prices(parseAtlante(html, app, "2026-12-31")), { "atlante-adhoc": [0.7, 0.7, 0.75] });
  const t = parseAtlante(html, app, "2027-01-01");
  assert.deepEqual(prices(t), { "atlante-adhoc": [0.7, 0.7, 0.75], "atlante-app": [0.6], "atlante-go": [0.54] });
  assert.deepEqual(t.map((x) => x.versions[0]!.valid_from), [null, "2027-01-01", "2027-01-01"]);
  assert.deepEqual(t.map((x) => x.versions[0]!.base_fee), [null, null, { amount: 7.99, per: "month" }]);
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 99 }, { at_least: 100, up_to: 180 }, { over: 300 }]);
  const parse = (h: string, a = app) => () => parseAtlante(h, a, "2027-01-01");
  assert.throws(parse(change(html, "75c€/kWh", "desde 75c€/kWh")), /ad hoc prices/);
  assert.throws(parse(change(html, "o IEC e o IVA", "o IEC")), /scope of the ad hoc prices/);
  assert.throws(parse(change(html, "um valor total de", "um valor desde")), /single price/);
  assert.throws(parse(html, change(app, "0,54", "0,52")), /different prices/);
  assert.throws(parse(html, change(app, "7,99 €/mês", "7,99 €/ano")), /base fee/); // not the 9.99 € of another country
});

test("Enable Mobility: ad hoc prices and blocking fee by power, not the energy part of the app price", () => {
  const html = file("enable");
  const t = parseEnable(html);
  assert.deepEqual(prices(t), { "enable-mobility-adhoc": [0.46, 0.52, 0.58] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 99 }, { at_least: 100, up_to: 199 }, { at_least: 200 }]);
  assert.deepEqual(t[0]!.versions[0]!.blocking_fee, { status: "applies", rules: [
    { power_kw: { up_to: 99 }, per_minute: 0.2, after_minutes: 120, max: null },
    { power_kw: { at_least: 100, up_to: 199 }, per_minute: 0.2, after_minutes: 90, max: null },
    { power_kw: { at_least: 200 }, per_minute: 0.2, after_minutes: 60, max: null },
  ] });
  assert.throws(() => parseEnable(change(html, "0,52 €/kWh", "desde 0,52 €/kWh")), /price of Fast\\\+/);
  assert.throws(() => parseEnable(change(html, "IEC e IVA.", "IEC.")), /ad hoc section/);
  assert.throws(() => parseEnable(change(html, "após 60 min", "após 1 hora")), /price of UltraFast/);
});

test("Continente: app and bank card, without the voucher, only while up to date", () => {
  const html = file("continente");
  const t = parseContinente(html, "2026-12-30");
  assert.deepEqual(prices(t), { "continente-app": [0.35, 0.41, 0.45], "continente-adhoc": [0.4, 0.46, 0.5] });
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.power_kw), [{ up_to: 22 }, { up_to: 120 }, { over: 120, up_to: 350 }]);
  assert.deepEqual(t.map((x) => x.versions[0]!.blocking_fee), [
    { status: "applies", rules: [{ per_minute: 0.2, after_minutes: 15, after_charging: true, max: null }] }, { status: "unknown" },
  ]);
  assert.ok(t.every((x) => x.versions[0]!.source.method === "third_party"));
  const parse = (h: string) => () => parseContinente(h, "2026-12-30");
  assert.throws(() => parseContinente(html, "2027-02-12"), NeedsReview);
  assert.throws(parse(change(html, "IVA incluído", "sem IVA")), /app prices/);
  assert.throws(parse(change(html, "0,46 €/kWh", "desde 0,46 €/kWh")), /prices without app/);
  assert.throws(parse(change(html, "É igual em todas as lojas.", "Varia com a loja.")), /same price everywhere/);
  assert.throws(parse(change(html, "por minuto", "por hora")), /blocking fee/);
});

test("EDP: all-inclusive price for UVE members within its published period", () => {
  const html = file("edp-uve");
  assert.deepEqual(parseEdpUve(html, "2026-12-31"), []);
  const t = parseEdpUve(html, "2027-01-01");
  assert.deepEqual(prices(t), { "edp-uve": [0.5] });
  assert.equal(t[0]!.versions[0]!.valid_from, "2027-01-01");
  assert.equal(t[0]!.eligibility!.type, "membership");
  assert.equal(parseEdpUve(html, "2027-03-31").length, 1);
  assert.throws(() => parseEdpUve(html, "2027-04-01"), NeedsReview);
  assert.throws(() => parseEdpUve(change(html, "com tudo incluído", "de energia"), "2027-01-01"), /price not found/);
  assert.throws(() => parseEdpUve(html.replace("0,50", "0,52"), "2027-01-01"), /two different prices/);
});

test("Portuguese dates", () => {
  assert.equal(portugueseDate("1 de janeiro de 2027"), "2027-01-01");
  assert.equal(portugueseDate("31 de março de 2027"), "2027-03-31");
  assert.throws(() => portugueseDate("1 de enero de 2027"), /Cannot read date/);
});

test("Intermediate certificates are added once, in addition to the default ones", () => {
  const before = tls.getCACertificates("default").length;
  addIntermediates();
  addIntermediates();
  assert.equal(tls.getCACertificates("default").length, before + 3);
});
