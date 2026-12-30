import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, squash, type Provider } from "../../util.ts";

const url = "https://www.pfalzwerke.de/privatkunden/emobilitaet/unterwegs-laden";

export function parsePfalzwerke(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const tile = $(".tile").filter((_, el) => /^Preise für das Ad-Hoc-Laden/.test(squash($(el).find("h2").text())));
  const m = squash(tile.find(".wysiwyg").text()).match(/^AC: (\d+ Cent)\/kWh\* ?DC: (\d+ Cent)\/kWh/);
  if (tile.length !== 1 || !m) throw new Error("Pfalzwerke: ad hoc prices not found");
  return [{
    id: "pfalzwerke-adhoc", provider: "pfalzwerke", name: "Ad-hoc-Laden", kind: "adhoc",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [
        { price: parseAmount(m[1]!), precision: "exact", current: "AC" },
        { price: parseAmount(m[2]!), precision: "exact", current: "DC" },
      ],
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
    }],
  }];
}

export const pfalzwerke: Provider = {
  id: "pfalzwerke", name: "Pfalzwerke", url,
  load: async (fetchText) => parsePfalzwerke(await fetchText(url)),
};
