import * as cheerio from "cheerio";
import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { AC, addDays, NeedsReview, pageText, parseAmount, squash, type Provider } from "../../util.ts";
import { loadFdmAdhoc } from "./fdm.ts";

/** Fuel station chains with prices on their own website */

const DC = { current: "DC" } as const;
type Rule = Pick<EnergyPrice, "current" | "power_kw">;
const exact = (price: string, rule: Rule): EnergyPrice => ({ price: parseAmount(price, "DKK"), precision: "exact", ...rule });

const tariff = (
  provider: string, suffix: string, name: string, kind: ParsedTariff["kind"], url: string, energy: EnergyPrice[], notes?: string,
): ParsedTariff => ({
  id: `${provider}-${suffix}`, provider, name, kind,
  versions: [{
    valid_from: null, base_fee: null, energy,
    blocking_fee: { status: "unknown" },
    source: { url, method: "scraped" },
    ...(notes ? { notes } : {}),
  }],
});

const okUrl = "https://www.ok.dk/privat/produkter/opladning/ude/ladestander-priser";

export function parseOk(html: string): ParsedTariff[] {
  const text = pageText(html);
  const price = (label: string) => {
    const m = text.match(new RegExp(`${label.replace(/[()+]/g, "\\$&")} (\\d+,\\d+ kr\\./kWh)`));
    if (!m) throw new Error(`OK: price "${label}" not found`);
    return m[1]!;
  };
  if (!text.includes("Priserne er pr. kWh inkl. moms")) throw new Error("OK: VAT note not found");
  return [tariff("ok", "adhoc", "Ladestander-priser", "adhoc", okUrl, [
    exact(price("Normallader (3,7-22 kW)"), AC),
    exact(price("Hurtiglader (23-99 kW)"), { ...DC, power_kw: { over: 22, below: 100 } }),
    exact(price("Lynlader (100+ kW)"), { ...DC, power_kw: { at_least: 100 } }),
  ], "Guide prices, some locations differ. The same with the app or a payment card.")];
}

export const ok: Provider = {
  id: "ok", name: "OK", url: okUrl,
  load: async (fetchText) => parseOk(await fetchText(okUrl, "da")),
};

const circlekUrl = "https://www.circlek.dk/opladning/pris";

export function parseCircleK(html: string, today: string): ParsedTariff[] {
  const row = cheerio.load(html)("tr").toArray().map((el) => squash(cheerio.load(el).text())).filter((t) => t.includes("El-Lynlader"));
  const m = row[0]?.match(/El-Lynlader Pris inkl\. moms: (\d+,\d+) Dato: (\d{4}-\d\d-\d\d) Enhed: (kr\.\/kWh)/);
  if (row.length !== 1 || !m) throw new Error("Circle K: price not found unambiguously");
  if (today > addDays(m[2]!, 14)) throw new NeedsReview(`Circle K: price has not been updated since ${m[2]}`);
  return [tariff("circlek", "adhoc", "El-Lynlader", "adhoc", circlekUrl, [exact(`${m[1]} ${m[3]}`, DC)],
    "Price of the day, can change daily. Members of the free Extra programme pay less, the page does not say how much.")];
}

export const circlek: Provider = {
  id: "circlek", name: "Circle K", url: circlekUrl,
  load: async (fetchText, today) => parseCircleK(await fetchText(circlekUrl, "da"), today),
};

const q8Url = "https://www.q8.dk/priser/";

export function parseQ8(html: string): ParsedTariff[] {
  const m = pageText(html).match(
    /Priser på opladning af elbil Priserne er vejledende og kan variere\. Betalingsmetode Pris på 22kW Registrerede brugere i app\* (\d+,\d+ kr\/kWh) Engangsbetaling i app\* (\d+,\d+ kr\/kWh)/,
  );
  if (!m) throw new Error("Q8: prices not found");
  const notes = "Guide price, can vary. Only 22 kW, the page does not state the price of rapid chargers.";
  return [
    tariff("q8", "app", "Registrerede brugere i app", "registered", q8Url, [exact(m[1]!, AC)], notes),
    tariff("q8", "app-guest", "Engangsbetaling i app", "adhoc", q8Url, [exact(m[2]!, AC)], notes),
  ];
}

export const q8: Provider = {
  id: "q8", name: "Q8", url: q8Url,
  load: async (fetchText, today) => [
    ...parseQ8(await fetchText(q8Url, "da")),
    await loadFdmAdhoc(fetchText, today, "q8", "Q8"),
  ],
};

const unoxUrl = "https://unoxmobility.dk/privat/produkter/opladning";

export function parseUnoX(html: string): ParsedTariff[] {
  const m = pageText(html).match(
    /Det koster (\d+,\d+ kr\.\/kWh) at lynlade din elbil hos Uno-X, uanset om du benytter dit foretrukne betalingskort, Uno-X kort eller Uno-X Opladning app\..{0,120}?du betaler (\d+,\d+ kr\.\/kWh) med Uno-X Privatkort\./,
  );
  if (!m) throw new Error("Uno-X: prices not found");
  return [
    tariff("unox", "adhoc", "Lynladning", "adhoc", unoxUrl, [exact(m[1]!, DC)]),
    tariff("unox", "privatkort", "Uno-X Privatkort", "registered", unoxUrl, [exact(m[2]!, DC)]),
  ];
}

export const unox: Provider = {
  id: "unox", name: "Uno-X", url: unoxUrl,
  load: async (fetchText) => parseUnoX(await fetchText(unoxUrl, "da")),
};
