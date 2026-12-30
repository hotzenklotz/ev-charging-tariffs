import type { ParsedTariff } from "../../schema.ts";
import { AC, addDays, NeedsReview, pageText, type Provider } from "../../util.ts";
import { exact, find, polishDate, tariff } from "./common.ts";

/**
 * Operators have to report their prices to the public register EIPA. stacjeladowaniapojazdow.pl shows the median per operator
 * and updates it daily. Only used for operators that do not publish prices themselves and charge the same almost everywhere.
 */
const pageUrl = (slug: string) => `https://stacjeladowaniapojazdow.pl/cennik/${slug}`;

export function parseRegistry(html: string, today: string, id: string, label: string, url: string): ParsedTariff[] {
  const text = pageText(html);
  const date = String.raw`(\d+ \p{L}+ \d{4})`;
  const price = String.raw`(\d+,\d+ zł/kWh)`;
  const [asOf, ac, dc, reported] = find(text, new RegExp(
    String.raw`Według cennika zgłoszonego w rejestrze EIPA \(stan na ${date}\) ładowanie u ${label} kosztuje: ` +
    String.raw`AC \(do 22 kW\) ${price}, DC \(50-149 kW\) ${price}\. ` +
    String.raw`To mediana cen punktów tej sieci, a ostatnią aktualizację ceny operator zgłosił ${date}\.`, "u"), `${label}: prices`);
  find(text, /(Cena w EIPA to stawka zgłoszona przez operatora dla płatności bez abonamentu)/, `${label}: kind of price`);
  if (today > addDays(polishDate(asOf!), 14)) throw new NeedsReview(`${label}: page has not been updated since ${polishDate(asOf!)}`);
  if (today > addDays(polishDate(reported!), 180)) throw new NeedsReview(`${label}: operator has not reported prices since ${polishDate(reported!)}`);
  return [tariff({ id: `${id}-adhoc`, provider: id, name: "Bez abonamentu", kind: "adhoc" }, url, [{
    base_fee: null,
    energy: [exact(ac!, AC), exact(dc!, { current: "DC", power_kw: { at_least: 50, below: 150 } })],
    blocking_fee: { status: "unknown" },
    notes: "Median of the prices without subscription that the operator reported to the public register EIPA. A few stations differ.",
  }], "third_party")];
}

const fromRegistry = (id: string, name: string, label: string, slug: string): Provider => ({
  id, name, url: pageUrl(slug),
  load: async (fetchText, today) => parseRegistry(await fetchText(pageUrl(slug), "pl"), today, id, label, pageUrl(slug)),
});

export const lidl = fromRegistry("lidl", "Lidl", "Lidl", "lidl");
export const chargeeuropa = fromRegistry("chargeeuropa", "ChargeEuropa", "CHARGE POLSKA", "charge-polska");
