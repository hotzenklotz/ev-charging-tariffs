import * as cheerio from "cheerio";
import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { addDays, NeedsReview, parseAmount, squash, type Provider } from "../../util.ts";
import { withOverallRange } from "./concession.ts";
import { dutchDate } from "./dutch.ts";

/** Comparison site that lists the price of every concession with the day on which it was read. Its robots.txt allows everyone. */
const url = "https://erevergelijken.eu/laadtarieven/";
const REGIONS = ["amsterdam", "utrecht", "noord-holland-flevoland-utrecht", "groningen-drenthe", "zuid-holland-zeeland"];

function parseRegion(html: string, today: string): EnergyPrice[] {
  const $ = cheerio.load(html);
  const table = $("table").filter((_, el) => $(el).children("caption").text().startsWith("Tarieven per contract in "));
  if (table.length !== 1) throw new Error("Velian: table of contracts not found unambiguously");
  const header = table.find("thead th").toArray().map((el) => squash($(el).text()));
  const [kind, price, source] = ["Soort", "Per kWh", "Bron"].map((h) => header.indexOf(h));
  if (header[0] !== "Contract" || [kind, price, source].includes(-1)) throw new Error("Velian: unknown columns");

  return table.find("tbody tr").toArray().flatMap((tr): EnergyPrice[] => {
    const cells = $(tr).children().toArray();
    const spans = $(cells[0]).find("span").toArray().map((s) => squash($(s).text()));
    if (spans[0] !== "Velian") return [];
    const label = spans[1] ?? "";
    // Prices that change every month would often be outdated here.
    if (label.includes("wijzigt maandelijks")) return [];
    const m = label.match(/^(.+) \(([A-Z0-9]+)-?\)(?:, vast tarief (\d{4}))?$/);
    if (!m || squash($(cells[kind!]).text()) !== "Normaal (AC)") throw new Error(`Velian: unknown contract "${label}"`);
    const read = dutchDate(squash($(cells[source!]).children("span").last().text()));
    if (today > addDays(read, 45) || (m[3] && today.slice(0, 4) > m[3])) throw new NeedsReview(`Velian: price of ${m[2]} was last read on ${read}`);
    return [{
      price: parseAmount($(cells[price!]).text()), precision: "exact", current: "AC",
      location: { id: m[2]!.toLowerCase(), name: `${m[1]} (${m[2]})` },
    }];
  });
}

export function parseVelian(pages: string[], today: string): ParsedTariff[] {
  const areas = pages.flatMap((html) => {
    const prices = parseRegion(html, today);
    if (!prices.length) throw new Error("Velian: no prices found for a region");
    return prices;
  });
  return [{
    id: "velian-adhoc", provider: "velian", name: "Ad hoc", kind: "adhoc",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: withOverallRange(areas, ["AC"]),
      blocking_fee: { status: "unknown" },
      source: { url, method: "third_party" },
      notes: "Locations are concession contracts, their id is the start of the number on the charge point. The range spans all contracts listed. "
        + "In seven municipalities of the Zuidwest region (SGZWN) 0.01 EUR/kWh cheaper. Contracts whose price changes every month are not included.",
    }],
  }];
}

export const velian: Provider = {
  id: "velian", name: "Velian (formerly Equans)", url,
  load: async (fetchText, today) => parseVelian(await Promise.all(REGIONS.map((r) => fetchText(`${url}${r}/`, "nl"))), today),
};
