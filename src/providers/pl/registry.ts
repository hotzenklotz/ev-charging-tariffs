import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { AC, addDays, DC_FROM_150, NeedsReview, pageText, type Provider } from "../../util.ts";
import { exact, find, polishDate, tariff } from "./common.ts";

/**
 * Operators have to report their prices to the public register EIPA. stacjeladowaniapojazdow.pl shows the median per operator
 * and updates it daily. Only used for operators that do not publish prices themselves.
 */
const pageUrl = (slug: string) => `https://stacjeladowaniapojazdow.pl/cennik/${slug}`;

const CLASSES: Record<string, Omit<EnergyPrice, "price" | "price_max" | "precision">> = {
  "AC (do 22 kW)": AC,
  "DC (50-149 kW)": { current: "DC", power_kw: { at_least: 50, below: 150 } },
  "HPC (150 kW i więcej)": DC_FROM_150,
};

export function parseRegistry(html: string, today: string, id: string, label: string, url: string, notes?: string): ParsedTariff[] {
  const text = pageText(html);
  const date = String.raw`(\d+ \p{L}+ \d{4})`;
  const [asOf, list, reported] = find(text, new RegExp(
    String.raw`Według cennika zgłoszonego w rejestrze EIPA \(stan na ${date}\) ładowanie u ${label} kosztuje: ` +
    String.raw`([^.]+)\. ` +
    String.raw`To mediana cen punktów tej sieci, a ostatnią aktualizację ceny operator zgłosił ${date}\.`, "u"), `${label}: prices`);
  find(text, /(Cena w EIPA to stawka zgłoszona przez operatora dla płatności bez abonamentu)/, `${label}: kind of price`);
  if (today > addDays(polishDate(asOf!), 14)) throw new NeedsReview(`${label}: page has not been updated since ${polishDate(asOf!)}`);
  if (today > addDays(polishDate(reported!), 180)) throw new NeedsReview(`${label}: operator has not reported prices since ${polishDate(reported!)}`);

  const energy = list!.split(", ").map((part) => {
    const [kind, amount] = find(part, /^((?:AC|DC|HPC) \([^)]+\)) (\d+,\d+ zł\/kWh)$/, `${label}: prices`);
    const rule = CLASSES[kind!];
    if (!rule) throw new Error(`${label}: unknown power class "${kind}"`);
    return exact(amount!, rule);
  });
  return [tariff({ id: `${id}-adhoc`, provider: id, name: "Bez abonamentu", kind: "adhoc" }, url, [{
    base_fee: null,
    energy,
    blocking_fee: { status: "unknown" },
    notes: notes ?? "Median of the prices without subscription that the operator reported to the public register EIPA. A few stations differ.",
  }], "third_party")];
}

const fromRegistry = (id: string, name: string, label: string, slug: string, notes?: string): Provider => ({
  id, name, url: pageUrl(slug),
  load: async (fetchText, today) => parseRegistry(await fetchText(pageUrl(slug), "pl"), today, id, label, pageUrl(slug), notes),
});

export const lidl = fromRegistry("lidl", "Lidl", "Lidl", "lidl");
export const chargeeuropa = fromRegistry("chargeeuropa", "ChargeEuropa", "CHARGE POLSKA", "charge-polska");
export const tesla = fromRegistry(
  "tesla", "Tesla Supercharger", "Tesla Poland", "tesla",
  "Median of the prices without subscription that Tesla Poland reported to the public register EIPA. Actual prices in the Tesla app vary by location and time of day.",
);
