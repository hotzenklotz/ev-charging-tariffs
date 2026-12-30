import type { ParsedTariff } from "../../schema.ts";
import { addDays, MONTHS, NeedsReview, pageText, type Provider } from "../../util.ts";
import { chf, chfPrice, chfRange, find, tariff } from "./common.ts";

/** Private overview of fast charging prices with a monthly date, for operators that do not publish prices on their own website. */
const url = "https://pv-strom.ch/e-auto-laden-schweiz";

function overview(html: string, today: string): string {
  const text = pageText(html);
  const [name, year] = find(text, /Stand Preise: (\p{L}+) (\d{4}) Preise in CHF pro kWh/u, "pv-strom.ch: date of the prices");
  const month = MONTHS.indexOf(name!) + 1;
  if (!month) throw new Error(`pv-strom.ch: cannot read month "${name}"`);
  const asOf = `${year}-${String(month).padStart(2, "0")}-01`;
  if (today > addDays(asOf, 90)) throw new NeedsReview(`pv-strom.ch: prices have not been updated since ${name} ${year}`);
  return text;
}

export function parseTesla(html: string, today: string): ParsedTariff[] {
  const [low, fee, memberLow] = find(overview(html, today),
    /Tesla Supercharger Preis je nach Standort und Uhrzeit, Laden mit der Tesla-App\. Ohne Mitgliedschaft ca\. (\d+\.\d+–\d+\.\d+ CHF\/kWh), .{0,40}?\. Supercharger-Mitgliedschaft \((CHF \d+\.\d+)\/Monat\): ca\. (\d+\.\d+–\d+\.\d+ CHF\/kWh)\. /,
    "pv-strom.ch: Tesla");
  const notes = "Approximate range over all locations and times of day, the Tesla app is authoritative. " +
    "An idle fee may be charged after the end of the charging session.";
  const terms = (price: string) => ({ energy: [{ ...chfPrice(price), current: "DC" as const }], blocking_fee: { status: "unknown" as const }, notes });
  return [
    tariff({ id: "tesla-app", provider: "tesla", name: "Supercharger without membership", kind: "registered" }, url,
      { base_fee: null, ...terms(low!) }, "third_party"),
    tariff({ id: "tesla-membership", provider: "tesla", name: "Supercharging membership", kind: "subscription" }, url,
      { base_fee: { amount: chf(fee!), per: "month" }, ...terms(memberLow!) }, "third_party"),
  ];
}

export function parseAgrola(html: string, today: string): ParsedTariff[] {
  const [usual, cheaper, minute, perMinute] = find(overview(html, today),
    /Agrola \/ PowerUp Mit der Agrola-App meist (\d+\.\d+ CHF\/kWh), an einzelnen Standorten günstiger \(((?:[\p{L} .-]+ \d+\.\d+,? ?)+)CHF\/kWh\)\. Kein Abo\. .{0,90}?Blockiergebühr ab (\d+) Min\.: (\d+\.\d+ CHF)\/Min\. Preis ohne App unbekannt\./u,
    "pv-strom.ch: AGROLA");
  const lowest = Math.min(...[...cheaper!.matchAll(/\d+\.\d+/g)].map((m) => Number(m[0])));
  return [tariff({ id: "agrola-app", provider: "agrola", name: "AGROLA app", kind: "registered" }, url, {
    base_fee: null,
    energy: [{ ...chfRange(`CHF ${lowest}`, usual!), current: "DC" }],
    blocking_fee: { status: "possible", rules: [{ current: "DC", per_minute: chf(perMinute!), after_minutes: Number(minute) - 1, max: null }] },
    notes: "The upper price applies at most locations, only a few are cheaper. Fast charging from 50 kW.",
  }, "third_party")];
}

const provider = (id: string, name: string, parse: typeof parseTesla): Provider => ({
  id, name, url, load: async (fetchText, today) => parse(await fetchText(url), today),
});
export const tesla = provider("tesla", "Tesla Supercharger", parseTesla);
export const agrola = provider("agrola", "AGROLA", parseAgrola);
