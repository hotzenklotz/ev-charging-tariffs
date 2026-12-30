import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, parsePrice, type Provider } from "../../util.ts";

const url = "https://ignitison.lv/cenas";

export function parseIgnitis(html: string): ParsedTariff[] {
  const text = pageText(html);
  const kwh = String.raw`no–līdz (\S+ €\/kWh)`;
  const [slow, fast, ultra] = find(text, new RegExp(
    `Lēnā uzlāde Stacijas jauda līdz 44 kW ${kwh} .{0,40}Ātrā uzlāde Stacijas jauda 45 - 149 kW ${kwh} .{0,40}Ultra ātrā uzlāde Stacijas jauda no 150 kW ${kwh}`),
  "Ignitis ON: prices");
  find(text, /(Norādītās uzlādes cenas ir derīgas tikai Ignitis ON stacijām)/, "Ignitis ON: own network");
  find(text, /(Augstāk minētās cenas ir norādītas ar PVN)/, "Ignitis ON: VAT");
  const [free, fee] = find(text,
    /pēc (\d+) minūtēm DC un HPC uzlādes konektoriem tiek piemērota dīkstāves maksa (\S+ EUR)\/min\. Dīkstāves maksa netiek piemērota AC uzlādes konektoriem/,
    "Ignitis ON: blocking fee");
  return [{
    id: "ignitis-on-adhoc", provider: "ignitis-on", name: "Ignitis ON", kind: "adhoc",
    versions: [{
      valid_from: null,
      base_fee: null,
      // The classes refer to the station, not to AC and DC.
      energy: [
        { ...parsePrice(slow!), power_kw: { up_to: 44 } },
        { ...parsePrice(fast!), power_kw: { at_least: 45, below: 150 } },
        { ...parsePrice(ultra!), power_kw: { at_least: 150 } },
      ],
      blocking_fee: { status: "applies", rules: [
        { current: "DC", per_minute: parseAmount(fee!), after_minutes: Number(free), after_charging: true, max: null },
      ] },
      source: { url, method: "scraped" },
      notes: "The page does not distinguish between app and payment without registration. The power is that of the station. Partner stations have other prices.",
    }],
  }];
}

export const ignitis: Provider = {
  id: "ignitis-on", name: "Ignitis ON", url,
  load: async (fetchText) => parseIgnitis(await fetchText(url, "lv")),
};
