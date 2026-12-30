import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { AC, DC_BELOW_150, DC_FROM_150, parseAmount, squash, type Provider } from "../../util.ts";

const url = "https://www.lidl.de/c/e-ladesaeulen/s10007751";

export function parseLidl(html: string): ParsedTariff[] {
  const text = squash(cheerio.load(html)("body").text());
  const m = text.match(/Discount-Preis je Kilowattstunde mit Lidl Plus beträgt: ?AC: (\d+,\d+ ?€) je kWh ?DC: (\d+,\d+ ?€) je kWh ?HPC: (\d+,\d+ ?€) je kWh/);
  if (!m) throw new Error("Lidl: prices not found");
  return [{
    id: "lidl-plus", provider: "lidl", name: "Lidl Plus", kind: "registered",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [AC, DC_BELOW_150, DC_FROM_150].map((rule, i) => ({ price: parseAmount(m[i + 1]!), precision: "exact", ...rule })),
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
      notes: "The page does not define HPC. 150 kW is assumed, as at Kaufland. Temporary promotions are not included.",
    }],
  }];
}

export const lidl: Provider = {
  id: "lidl", name: "Lidl", url,
  load: async (fetchText) => parseLidl(await fetchText(url)),
};
