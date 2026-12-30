import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, squash, type Provider } from "../../util.ts";

const url = "https://www.teag-mobil.de/";

export function parseTeag(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  $("script,style").remove();
  // The price is only mentioned in news posts on the home page, so all of them must agree.
  const prices = new Set([...squash($("body").text()).matchAll(/(\d+ Cent)\/kWh[^.]{0,120}?ohne Grundgebühr/g)].map((m) => m[1]!));
  if (prices.size !== 1) throw new Error(`TEAG Mobil: price not found unambiguously (${[...prices].join(", ") || "none"})`);
  return [{
    id: "teag", provider: "teag", name: "TEAG Mobil", kind: "adhoc",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [{ price: parseAmount([...prices][0]!), precision: "exact" }],
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
      notes: "Same price with the app and by bank card at all TEAG Mobil stations.",
    }],
  }];
}

export const teag: Provider = {
  id: "teag", name: "TEAG Mobil", url,
  load: async (fetchText) => parseTeag(await fetchText(url)),
};
