import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, squash, type Provider } from "../../util.ts";

const url = "https://www.ewe-go.de/ladetarif";

export function parseEwe(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const metric = $(".pricing-metric").filter((_, el) =>
    /^EWE Go[- ]Ladestation$/.test(squash($(el).find(".pricing-metric__headline").text())));
  if (metric.length !== 1) throw new Error("EWE Go: price for own stations not found unambiguously");
  if (squash(metric.find(".pricing-metric__unit").text()) !== "/ kWh") throw new Error("EWE Go: unexpected unit");

  // Statements the mapping relies on. If they disappear, fail instead of guessing.
  const text = squash($("body").text());
  for (const claim of ["Gleiche Preise für AC- und DC-Laden", "Keine monatliche Grundgebühr"])
    if (!text.includes(claim)) throw new Error(`EWE Go: statement "${claim}" missing`);
  if (!/Blockiergebühr ausschließlich an Partner-Ladestationen/.test(text))
    throw new Error("EWE Go: blocking fee rule changed");

  return [{
    id: "ewe-go", provider: "ewe-go", name: "EWE Go Ladetarif", kind: "registered",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [{ price: parseAmount(metric.find(".pricing-metric__value").text()), precision: "exact" }],
      blocking_fee: { status: "none" },
      source: { url, method: "scraped" },
    }],
  }];
}

export const ewe: Provider = {
  id: "ewe-go", name: "EWE Go", url,
  load: async (fetchText) => parseEwe(await fetchText(url)),
};
