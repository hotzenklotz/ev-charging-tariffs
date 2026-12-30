import * as cheerio from "cheerio";
import { z } from "zod";
import reviewedJson from "./manual/enbw-tiles.json" with { type: "json" };
import { isoDate, type ParsedTariff } from "../../schema.ts";
import { adacUrl, parseAdac } from "./sources/adac.ts";
import { NeedsReview, parseAmount, squash, type Provider } from "../../util.ts";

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
 * URL contains a version ID that changes with every new file. After a change, ADAC provides the prices.
 */
export function parseEnbw(html: string, reviewed: Reviewed, adacHtml: string, today: string): ParsedTariff[] {
  try {
    return tariffs(html, reviewed);
  } catch (err) {
    if (!(err instanceof NeedsReview)) throw err;
    const adac = parseAdac(adacHtml, today);
    const tile = (size: Size) => {
      const t = adac.tariff(`EnBW mobility+ ${size}`);
      const price = (label: string) => {
        const ac = t.price("AC", label), dc = t.price("DC", label);
        if (ac?.precision !== "exact" || dc?.precision !== "exact" || ac.price !== dc.price)
          throw new NeedsReview(`EnBW: ADAC lists no uniform price for ${size}`);
        return ac.price;
      };
      return { price: price("EnBW"), customer_price: price("Vorteilstarif"), monthly_fee: t.baseFee ? parseAmount(t.baseFee) : 0 };
    };
    const tiles = { S: tile("S"), M: tile("M"), L: tile("L") };
    const unchanged = SIZES.every((s) => (Object.keys(tiles[s]) as (keyof Prices)[]).every((k) => tiles[s][k] === reviewed.tiles[s][k]));
    // Either ADAC has not noticed the change yet, or only the design of the tiles changed.
    if (unchanged) throw new NeedsReview(`${err.message} (ADAC still lists the old prices)`);
    return tariffs(html, { valid_from: null, tiles });
  }
}

const SIZES = ["S", "M", "L"] as const;
type Size = (typeof SIZES)[number];
type Prices = Omit<z.infer<typeof Tile>, "src">;

function tariffs(html: string, prices: Reviewed | { valid_from: null; tiles: Record<Size, Prices> }): ParsedTariff[] {
  const $ = cheerio.load(html);
  const text = squash($("body").text());
  const fee = text.match(/über (\d+) Stunden fällt eine Blockiergebühr von (\d+) Cent pro zusätzliche Minute an, jedoch nicht mehr als (\d+),(\d{2}) €/);
  if (!fee) throw new Error("EnBW: blocking fee not found");
  if ("customer_tile_src" in prices) checkUnchanged($, text, prices);

  const tariff = (size: Size, customer: boolean): ParsedTariff => {
    const tile = prices.tiles[size];
    return {
      id: `enbw-${customer ? "customer-" : ""}${size.toLowerCase()}`,
      provider: "enbw",
      name: `EnBW mobility+ ${customer ? "Vorteils-Tarif" : "Ladetarif"} ${size}`,
      kind: tile.monthly_fee ? "subscription" : "registered",
      ...(customer ? { eligibility: { type: "energy_contract", description: "EnBW electricity, gas or heating electricity customers" } } : {}),
      versions: [{
        valid_from: prices.valid_from,
        base_fee: tile.monthly_fee ? { amount: tile.monthly_fee, per: "month" } : null,
        energy: [{ price: customer ? tile.customer_price : tile.price, precision: "exact" }],
        blocking_fee: {
          status: "applies",
          rules: [{ per_minute: Number(fee[2]) / 100, after_minutes: Number(fee[1]) * 60, max: Number(`${fee[3]}.${fee[4]}`) }],
        },
        source: prices.valid_from ? { url, method: "reviewed" } : { url: adacUrl, method: "third_party" },
      }],
    };
  };
  return [...SIZES.map((s) => tariff(s, false)), ...SIZES.map((s) => tariff(s, true))];
}

function checkUnchanged($: cheerio.CheerioAPI, text: string, reviewed: Reviewed): void {
  if (!/Vorteils-Tarifen S, M und L .{0,200}Rabatt in Höhe von 10 %/.test(text))
    throw new NeedsReview("EnBW: discount for energy customers changed, please check customer_price in src/providers/de/manual/enbw-tiles.json");

  const checkTile = (label: string, alt: RegExp, expected: string) => {
    const img = $("img").filter((_, el) => alt.test($(el).attr("alt") ?? ""));
    if (img.length !== 1) throw new Error(`EnBW: tile ${label} not found unambiguously`);
    const src = img.attr("src")!.split("?")[0]!;
    if (src !== expected) throw new NeedsReview(`EnBW: new tile ${label}, please read it and update src/providers/de/manual/enbw-tiles.json: ${src}`);
  };
  for (const size of SIZES) checkTile(size, new RegExp(`mobility\\+ Ladetarif ${size}\\b`), reviewed.tiles[size].src);
  checkTile("Vorteils-Tarif", /Ladetarifkachel M dunkelblau/, reviewed.customer_tile_src);
}

export const enbw: Provider = {
  id: "enbw", name: "EnBW mobility+", url,
  load: async (fetchText, today) => {
    const [html, adac] = await Promise.all([fetchText(url), fetchText(adacUrl).catch(() => "")]); // only needed after a change
    return parseEnbw(html, Reviewed.parse(reviewedJson), adac, today);
  },
};
