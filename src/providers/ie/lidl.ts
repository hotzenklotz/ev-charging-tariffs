import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { tariff } from "./irish.ts";

const url = "https://www.lidl.ie/c/electric-vehicle-charging-points/s10020571";

export function parseLidl(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /contactless payment on your debit card or through our third-party website when using selected EV chargers/, "Lidl: ways to pay");
  // The page writes "€0.63c/kWh".
  const [dc, ac] = find(text,
    /Our D\/C charging prices are only (€0\.\d\d)c\/kWh ?, .{0,160}? A\/C Charging available for only (€0\.\d\d)c\/kWh/, "Lidl: prices");
  return [tariff({ id: "lidl-adhoc", provider: "lidl", name: "Website / contactless", kind: "adhoc" }, {
    energy: [
      { price: parseAmount(ac!), precision: "exact", current: "AC" },
      { price: parseAmount(dc!), precision: "exact", current: "DC" },
    ],
    source: { url, method: "scraped" },
  })];
}

export const lidl: Provider = {
  id: "lidl", name: "Lidl", url,
  load: async (fetchText) => parseLidl(await fetchText(url, "en")),
};
