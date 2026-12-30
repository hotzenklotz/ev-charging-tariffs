import * as cheerio from "cheerio";
import { z } from "zod";
import reviewedJson from "../../manual/enbw-tiles.json" with { type: "json" };
import { isoDate, type ParsedTariff } from "../schema.ts";
import { NeedsReview, squash, type Provider } from "../util.ts";

const url = "https://www.enbw.com/elektromobilitaet/produkte/ladetarife";

const Tile = z.strictObject({
  src: z.url(),
  price: z.number(),
  /** "Vorteils-Tarif" for EnBW energy customers: 10 % off, which EnBW rounds down to a full cent */
  customer_price: z.number(),
  monthly_fee: z.number(),
});
const Reviewed = z.strictObject({
  valid_from: isoDate,
  customer_tile_src: z.url(),
  tiles: z.strictObject({ S: Tile, M: Tile, L: Tile }),
});
export type Reviewed = z.infer<typeof Reviewed>;

/**
 * EnBW shows its prices only as SVGs with text converted to paths. OCR misreads them, e.g. "199€"
 * instead of "11,99 €". So a human read the tiles, and we check that they are unchanged: the image
 * URL contains a version ID that changes with every new file.
 */
export function parseEnbw(html: string, reviewed: Reviewed): ParsedTariff[] {
  const $ = cheerio.load(html);
  const text = squash($("body").text());
  const fee = text.match(/über (\d+) Stunden fällt eine Blockiergebühr von (\d+) Cent pro zusätzliche Minute an, jedoch nicht mehr als (\d+),(\d{2}) €/);
  if (!fee) throw new Error("EnBW: blocking fee not found");
  if (!/Vorteils-Tarifen S, M und L .{0,200}Rabatt in Höhe von 10 %/.test(text))
    throw new NeedsReview("EnBW: discount for energy customers changed, please check customer_price in manual/enbw-tiles.json");

  const checkTile = (label: string, alt: RegExp, expected: string) => {
    const img = $("img").filter((_, el) => alt.test($(el).attr("alt") ?? ""));
    if (img.length !== 1) throw new Error(`EnBW: tile ${label} not found unambiguously`);
    const src = img.attr("src")!.split("?")[0]!;
    if (src !== expected) throw new NeedsReview(`EnBW: new tile ${label}, please read it and update manual/enbw-tiles.json: ${src}`);
  };
  const sizes = ["S", "M", "L"] as const;
  for (const size of sizes) checkTile(size, new RegExp(`mobility\\+ Ladetarif ${size}\\b`), reviewed.tiles[size].src);
  checkTile("Vorteils-Tarif", /Ladetarifkachel M dunkelblau/, reviewed.customer_tile_src);

  const tariff = (size: (typeof sizes)[number], customer: boolean): ParsedTariff => {
    const tile = reviewed.tiles[size];
    return {
      id: `enbw-${customer ? "customer-" : ""}${size.toLowerCase()}`,
      provider: "enbw",
      name: `EnBW mobility+ ${customer ? "Vorteils-Tarif" : "Ladetarif"} ${size}`,
      kind: tile.monthly_fee ? "subscription" : "registered",
      ...(customer ? { eligibility: { type: "energy_contract", description: "EnBW electricity, gas or heating electricity customers" } } : {}),
      versions: [{
        valid_from: reviewed.valid_from,
        base_fee: tile.monthly_fee ? { amount: tile.monthly_fee, per: "month" } : null,
        energy: [{ price: customer ? tile.customer_price : tile.price, precision: "exact" }],
        blocking_fee: {
          status: "applies", per_minute: Number(fee[2]) / 100, after_minutes: Number(fee[1]) * 60,
          max: Number(`${fee[3]}.${fee[4]}`),
        },
        source: { url, method: "reviewed" },
      }],
    };
  };
  return [...sizes.map((s) => tariff(s, false)), ...sizes.map((s) => tariff(s, true))];
}

export const enbw: Provider = {
  id: "enbw", name: "EnBW mobility+", url,
  load: async (fetchText) => parseEnbw(await fetchText(url), Reviewed.parse(reviewedJson)),
};
