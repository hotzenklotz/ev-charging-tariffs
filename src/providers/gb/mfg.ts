import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { tariff } from "./british.ts";

const url = "https://www.motorfuelgroup.com/ev-power/";

export function parseMfg(html: string): ParsedTariff[] {
  const [app, standard] = find(pageText(html),
    /How much does it cost\? (\d+p per kWh) – App Exclusive\. .{0,90}? (\d+p per kWh) – Standard rate\. Applies to contactless and card payments at the charger\./,
    "MFG: prices");
  const terms = (price: string) => ({
    energy: [{ price: parseAmount(price, "GBP"), precision: "exact" as const, current: "DC" as const }],
    source: { url, method: "scraped" as const },
  });
  return [
    tariff({ id: "mfg-app", provider: "mfg", name: "MFG Connect App", kind: "registered" }, terms(app!)),
    tariff({ id: "mfg-adhoc", provider: "mfg", name: "Standard rate", kind: "adhoc" }, terms(standard!)),
  ];
}

export const mfg: Provider = {
  id: "mfg", name: "MFG EV Power", url,
  load: async (fetchText) => parseMfg(await fetchText(url, "en")),
};
