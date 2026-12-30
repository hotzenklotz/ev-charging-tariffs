import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseBestcharge, tariffArticle } from "../src/providers/lu/bestcharge.ts";
import { parseEnodrive } from "../src/providers/lu/enodrive.ts";
import { parseLidl } from "../src/providers/lu/lidl.ts";
import { parseQ8 } from "../src/providers/lu/q8.ts";
import { parseShell, tableUrl } from "../src/providers/lu/shell.ts";
import { latestNews, parseSudstroum } from "../src/providers/lu/sudstroum.ts";
import type { ParsedTariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

// Page excerpts from 2026-12-30
const path = (name: string) => new URL(`./fixtures/lu/${name}`, import.meta.url);
const file = (name: string) => readFileSync(path(name), "utf8");
const prices = (ts: ParsedTariff[], version = 0) =>
  Object.fromEntries(ts.map((t) => [t.id, t.versions[version]!.energy.map((e) => e.price)]));

test("enodrive: current and announced prices at Chargy and SuperChargy", () => {
  const html = file("enodrive.html");
  const t = parseEnodrive(html, "2026-12-30");
  assert.deepEqual(prices(t), { "enodrive-registered": [0.528, 0.6185], "enodrive-adhoc": [0.568, 0.62] });
  assert.deepEqual(prices(t, 1), { "enodrive-registered": [0.564, 0.596], "enodrive-adhoc": [0.59, 0.6] });
  assert.deepEqual(t[0]!.versions.map((v) => v.valid_from), ["2026-10-01", "2027-01-01"]);
  assert.deepEqual(t[0]!.versions[0]!.energy.map((e) => e.current), ["AC", "DC"]);
  assert.throws(() => parseEnodrive(html.replaceAll("INKL. MWST.", "EXKL. MWST."), "2026-12-30"), /price/);
  assert.throws(() => parseEnodrive(html.replaceAll("Preis ab dem", "Preis"), "2026-12-30"), /period/);
  assert.throws(() => parseEnodrive(html.replaceAll("Preis ab dem 1. Januar 2027", "Preis vom 1. Januar 2027 bis zum 31. März 2027"), "2027-04-01"), NeedsReview);
});

test("Bestcharge: one price for card and account, from the only article about prices", () => {
  const sitemap = file("bestcharge-sitemap.xml");
  const url = tariffArticle(sitemap);
  assert.equal(url, "https://petro-center.lu/de/ihr-bestcharge-ladetarif-sinkt-zum-1-juli/");
  const newer = "<loc>https://petro-center.lu/de/neue-preise-bei-bestcharge/</loc></urlset>";
  assert.throws(() => tariffArticle(sitemap.replace("</urlset>", newer)), NeedsReview);

  const html = file("bestcharge.html");
  const t = parseBestcharge(html, url);
  assert.deepEqual(prices(t), { "bestcharge-account": [0.53], "bestcharge-adhoc": [0.53] });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!, { valid_from: "2026-07-01", energy: [{ current: "DC", power_kw: { at_least: 50 } }] });
  assert.throws(() => parseBestcharge(html.replace("Der Tarif ist derselbe", "Der Tarif ist verschieden"), url), /price/);
});

test("Sudstroum: prices from the latest news about charging prices", () => {
  const news = file("sudstroum-news.html");
  const url = latestNews(news);
  assert.equal(url, "https://www.sudstroum.lu/en/e-mobility-price-reduction-as-of-june-1-2026/");
  const newer = '<a class="box-news" href="https://www.sudstroum.lu/en/new/"><h3>New tariffs for public charging</h3></a>';
  assert.equal(latestNews(newer + news), "https://www.sudstroum.lu/en/new/");
  assert.throws(() => latestNews(news.replace("E-mobility", "Telecom")), /no news/);

  const html = file("sudstroum.html");
  const t = parseSudstroum(html, url);
  assert.deepEqual(prices(t), { "sudstroum-card": [0.455, 0.535] });
  assert.partialDeepStrictEqual(t[0]!.versions[0]!, { valid_from: "2026-06-01", base_fee: { amount: 12, per: "year" } });
  assert.throws(() => parseSudstroum(html.replace("VAT included", "VAT excluded"), url), /prices/);
});

test("Lidl: app and website prices without the expired coupon", () => {
  const html = file("lidl.html");
  const t = parseLidl(html);
  assert.deepEqual(prices(t), { "lidl-plus": [0.45, 0.55], "lidl-adhoc": [0.5, 0.68] });
  assert.match(t[0]!.versions[0]!.notes!, /state contribution/);
  assert.equal(t[1]!.versions[0]!.notes, undefined);
  assert.throws(() => parseLidl(html.replace("DC: 0,55€/kWh", "DC: 0,55€/min")), /Lidl Plus/);
  assert.throws(() => parseLidl(html.replace("La contribution étatique", "Hors contribution étatique")), /footnote/);
});

test("Q8: price in Luxembourg, not the Belgian one", () => {
  const html = file("q8.html");
  assert.deepEqual(prices(parseQ8(html)), { "q8-card": [0.68], "q8-adhoc": [0.68] });
  assert.throws(() => parseQ8(html.replace("au Luxembourg", "aux Pays-Bas")), /price/);
});

test("Shell: prices from the linked spreadsheet, transaction fee only with the charge card", () => {
  const json = file("shell.json"), xlsx = readFileSync(path("shell.xlsx"));
  assert.match(tableUrl(json), /Tarifs-de-Shell-Recharge-Luxembourg\.xlsx$/);
  assert.throws(() => tableUrl(json.replaceAll(".xlsx", ".pdf")), /price table/);
  const t = parseShell(json, xlsx);
  assert.deepEqual(prices(t), { "shell-card": [0.65], "shell-adhoc": [0.69] });
  assert.deepEqual(t.map((x) => x.versions[0]!.energy[0]!.session_fee), [0.35, undefined]);
  assert.deepEqual(t[0]!.versions[0]!.energy[0]!.power_kw, { over: 50 });
  assert.throws(() => parseShell(json.replaceAll("frais de transaction", "frais"), xlsx), /transaction fee/);
  assert.throws(() => parseShell(json, Buffer.from("<html>")), /xlsx/);
});
