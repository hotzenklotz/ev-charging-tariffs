import type { ParsedTariff } from "../../schema.ts";
import { find, pageText } from "../../util.ts";
import { eur, exact, provider, tariff, type Energy } from "./common.ts";

const url = "https://www.winkcharging.com/bg/charging";
const stationsUrl = "https://www.winkcharging.com/bg/stations";

export function parseWink(html: string, stationsHtml: string): ParsedTariff[] {
  const [acKw, ac, dcKw, dc] = find(pageText(html),
    /Без абонамент и без първоначална такса\. Плащате само за заредената енергия\. AC зареждане до (\d+) kW (\S+) € \/ kWh DC бързо зареждане до (\d+) kW (\S+) € \/ kWh/,
    "Wink: prices");
  const stations = pageText(stationsHtml);
  const count = Number(find(stations, /Виж на картата (\d+) локации/, "Wink: number of locations")[0]);
  const rows = [...stations.matchAll(/ · ((?:AC|DC) \d+ kW(?:, (?:AC|DC) \d+ kW)*) Цена (от )?(\d,\d\d) € \/ kWh/g)];
  if (rows.length !== count) throw new Error(`Wink: read ${rows.length} of ${count} locations`);

  // Most stations cost more than the general price list says, so the prices of all locations count, too.
  const energy = ([["AC", ac, acKw], ["DC", dc, dcKw]] as const).map(([current, listed, kw]): Energy => {
    const own = rows.filter(([, chargers, from]) => !from && chargers!.split(", ").every((c) => c.startsWith(current))).map((r) => r[3]!);
    if (!own.length) throw new Error(`Wink: no ${current} station with a clear price`);
    const prices = [listed!, ...own].map(eur);
    const [price, price_max] = [Math.min(...prices), Math.max(...prices)];
    const rule = { current, power_kw: { up_to: Number(kw) } };
    return price === price_max ? exact(listed!, rule) : { price, price_max, precision: "range", ...rule };
  });
  return [tariff({ id: "wink-app", provider: "wink", name: "WINK CHARGING", kind: "registered" }, url, {
    energy,
    notes: `The general price list states AC ${eur(ac!)} and DC ${eur(dc!)} EUR/kWh, the list of stations has the price of each one. The pages do not mention VAT.`,
  })];
}

export const wink = provider("wink", "Wink Charging", [url, stationsUrl], ([html, stations]) => parseWink(html!, stations!));
