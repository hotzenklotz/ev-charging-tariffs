import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { pageText, squash, type Provider } from "../../util.ts";
import { czk, find, tariff } from "./common.ts";

/** Fuel station chains */

const unknown = { status: "unknown" as const };

const orlenUrl = "https://www.orlen.cz/paliva/orlen-charge";

export function parseOrlen(html: string): ParsedTariff[] {
  const [price] = find(pageText(html),
    /nepotřebujete na ORLEN Charge žádnou aplikaci ani zdlouhavou registraci\. Jednoduše zaplatíte svou běžnou platební kartou .{0,80}\. Dobíjejte nyní za (\S+) Kč\/kWh\./,
    "ORLEN: price");
  return [tariff({ id: "orlen-adhoc", provider: "orlen", name: "ORLEN Charge", kind: "adhoc" }, orlenUrl, {
    base_fee: null, energy: [{ price: czk(price!), precision: "exact", current: "DC" }], blocking_fee: unknown,
    notes: "Only ORLEN Charge stations. Other operators run further chargers at ORLEN fuel stations at their own prices.",
  })];
}

const molUrl = "https://molplugee.cz/cz/ceny";

export function parseMol(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [per_minute, after] = ((m) => [czk(m[1]!), Number(m[0])])(find(text,
    /NORMAL \(AC\) AŽ DO 25 KW RAPID \(DC\) AŽ DO 99 KW ULTRA \(DC\) 100 KW A VÍCE TOLIK ZAPLATÍTE, POKUD NABÍJÍTE PŘES APLIKACI NEBO Webovou stránku Po (\d+) minutách účtujeme (\S+) CZK\/min POKUD MÁTE/,
    "MOL: columns and blocking fee"));
  // Each row starts with its label, which small screens repeat per price. In the registered row, the one for ULTRA is wrong.
  const row = (label: string, last: string) => find(text, new RegExp(
    String.raw`${label} ${label}: (\S+) CZK/ KWH ${label}: (\S+) CZK/ KWH ${last}: (\S+) CZK/ KWH`), `MOL: "${label}"`);
  const [yes, no] = ["POKUD MÁTE REGISTRACI", "POKUD NEMÁTE REGISTRACI"];
  const terms = ([ac, dc, ultra]: string[]) => ({
    base_fee: null,
    energy: [
      { price: czk(ac!), precision: "exact" as const, current: "AC" as const, power_kw: { up_to: 25 } },
      { price: czk(dc!), precision: "exact" as const, current: "DC" as const, power_kw: { below: 100 } },
      { price: czk(ultra!), precision: "exact" as const, current: "DC" as const, power_kw: { at_least: 100 } },
    ],
    blocking_fee: { status: "applies" as const, rules: [{ per_minute, after_minutes: after, max: null }] },
    notes: "Paid in the app or on the website. At the till of the fuel station, MOL sells packages of 20 or 40 kWh at a higher price.",
  });
  return [
    tariff({ id: "mol-registered", provider: "mol", name: "S registrací", kind: "registered" }, molUrl, terms(row(yes!, `(?:${yes}|${no})`))),
    tariff({ id: "mol-adhoc", provider: "mol", name: "Bez registrace", kind: "adhoc" }, molUrl, terms(row(no!, no!))),
  ];
}

const omvUrl = "https://www.omv.cz/cs/mobilita/e-mobilita/tarify-omv-emotion";

export function parseOmv(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const rows = $("table").first().find("tr").toArray().map((tr) => $(tr).find("td").toArray().map((td) => squash($(td).text())));
  const cell = (tariffName: string, label: string, pattern: RegExp) => {
    const column = rows[0]?.indexOf(tariffName) ?? -1;
    return find(rows.find((r) => r[0] === label)?.[column] ?? "", pattern, `OMV: ${tariffName}, "${label}"`);
  };
  if (rows.map((r) => r[0]).join() !== "Tarif,HPC,Blocking fee,Monthly fee") throw new Error("OMV: rows of the price table have changed");
  const energy = (name: string) => [{
    price: czk(cell(name, "HPC", /^(\S+) Kč\/kWh včetně DPH$/)[0]!), precision: "exact" as const, current: "DC" as const,
  }];
  const plans = ["Flow", "Boost"].map((short) => {
    const name = `eMotion ${short}`;
    const [fee] = cell(name, "Monthly fee", /^(\d+) Kč$/);
    const [per, after] = cell(name, "Blocking fee", /^(\S+) Kč\/min po (\d+) min$/);
    return tariff({ id: `omv-${short.toLowerCase()}`, provider: "omv", name, kind: fee === "0" ? "registered" : "subscription" }, omvUrl, {
      base_fee: fee === "0" ? null : { amount: czk(fee!), per: "month" }, energy: energy(name),
      blocking_fee: { status: "applies", rules: [{ current: "DC", per_minute: czk(per!), after_minutes: Number(after), max: null }] },
    });
  });
  const adhoc = "Ad-hoc (bez použití aplikace)";
  for (const label of ["Blocking fee", "Monthly fee"]) cell(adhoc, label, /^(Bez poplatků)$/);
  return [...plans, tariff({ id: "omv-adhoc", provider: "omv", name: "Ad-hoc", kind: "adhoc" }, omvUrl,
    { base_fee: null, energy: energy(adhoc), blocking_fee: { status: "none" } })];
}

const shellUrl = "https://www.shell.cz/dobijeni/cenik.html";
// The page is rendered from this data file.
const shellDataUrl = "https://www.shell.cz/dobijeni/cenik.model.json";

const strings = (node: unknown): string[] =>
  typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(strings) : [];

export function parseShell(json: string): ParsedTariff[] {
  const tables = strings(JSON.parse(json)).filter((s) => s.includes("<table") && s.includes("Lokalita Shell Recharge"));
  if (tables.length !== 1) throw new Error("Shell: price table not found");
  const $ = cheerio.load(tables[0]!);
  const [head, ...rows] = $("tr").toArray().map((tr) => $(tr).find("th,td").toArray().map((c) => squash($(c).text())));
  const column = head!.indexOf("Cena za kWh včetně DPH");
  if (column < 0 || !rows.length) throw new Error("Shell: price column not found");
  const prices = rows.map((r) => czk(find(r[column] ?? "", /^(\S+) Kč$/, `Shell: price of ${r[0]}`)[0]!));
  const [price, price_max] = [Math.min(...prices), Math.max(...prices)];
  return [tariff({ id: "shell-adhoc", provider: "shell", name: "Ad hoc", kind: "adhoc" }, shellUrl, {
    base_fee: null,
    energy: [price === price_max ? { price, precision: "exact" } : { price, price_max, precision: "range" }],
    blocking_fee: unknown,
    notes: `Fixed price per location: ${[...new Set(prices)].sort((a, b) => a - b)
      .map((p) => `${p} CZK at ${prices.filter((x) => x === p).length} of ${prices.length}`).join(", ")}.`,
  })];
}

const simple = (id: string, name: string, url: string, parse: (text: string) => ParsedTariff[], dataUrl = url): Provider => ({
  id, name, url, load: async (fetchText) => parse(await fetchText(dataUrl, "cs")),
});

export const orlen = simple("orlen", "ORLEN Charge", orlenUrl, parseOrlen);
export const mol = simple("mol", "MOL Plugee", molUrl, parseMol);
export const omv = simple("omv", "OMV eMotion", omvUrl, parseOmv);
export const shell = simple("shell", "Shell Recharge", shellUrl, parseShell, shellDataUrl);
