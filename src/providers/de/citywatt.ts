import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { AC, parseAmount, squash, type Provider } from "../../util.ts";

const url = "https://www.citywatt.de/ladenetz/";

export function parseCitywatt(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const box = $(".content-item").filter((_, el) => squash($(el).find("h3").text()) === "CHARGE@CITYWATT");
  const m = squash(box.text()).match(/ohne Grundgebühr.*AC \(bis 22kW\): (\d+,\d+ €)\/kWh\*? ?DC: (\d+,\d+ €)\/kWh/);
  if (box.length !== 1 || !m) throw new Error("Citywatt: prices not found");
  return [{
    id: "citywatt-app", provider: "citywatt", name: "CHARGE@CITYWATT", kind: "registered",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [
        { price: parseAmount(m[1]!), precision: "exact", ...AC },
        { price: parseAmount(m[2]!), precision: "exact", current: "DC" },
      ],
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
      notes: "Promotional prices at selected locations are not included.",
    }],
  }];
}

export const citywatt: Provider = {
  id: "citywatt", name: "Citywatt", url,
  load: async (fetchText) => parseCitywatt(await fetchText(url)),
};
