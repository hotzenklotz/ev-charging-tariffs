import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { parsePrice, squash, type Provider } from "../../util.ts";

const url = "https://incharge.vattenfall.de/unser-netzwerk/ladepreis";

export function parseVattenfall(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const cell = (label: string) => {
    const row = $(".price-list-table tr").filter((_, el) => squash($(el).children().first().text()).startsWith(label));
    if (row.length !== 1) throw new Error(`Vattenfall: row "${label}" not found unambiguously`);
    return squash(row.children().eq(1).text());
  };
  return [{
    id: "vattenfall-incharge", provider: "vattenfall", name: "Vattenfall InCharge", kind: "adhoc",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [
        { ...parsePrice(cell("AC (")), current: "AC" },
        { ...parsePrice(cell("DC (")), current: "DC" },
      ],
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
      notes: "Temporary promotions are not included.",
    }],
  }];
}

export const vattenfall: Provider = {
  id: "vattenfall", name: "Vattenfall InCharge", url,
  load: async (fetchText) => parseVattenfall(await fetchText(url)),
};
