import * as cheerio from "cheerio";
import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { AC, germanDate, NeedsReview, parseAmount, squash, type Provider } from "../../util.ts";

const url = "https://www.enodrive.lu/de/tarife/";

const NETWORKS: [string, Pick<EnergyPrice, "current" | "power_kw">][] = [
  ["Chargy Chargy OK", AC],
  ["SuperChargy SuperChargy OK", { current: "DC" }],
];

export function parseEnodrive(html: string, today: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  // Label and sublabel of a row are adjacent elements without a space.
  const text = (el: Parameters<typeof $>[0]) => squash($(el).html()!.replace(/<[^>]+>/g, " "));

  const versions = (heading: string): ParsedTariff["versions"] => {
    const blocks = $("h2, table").toArray();
    const at = blocks.findIndex((el) => el.name === "h2" && squash($(el).text()) === heading);
    const table = blocks[at + 1];
    if (at < 0 || table?.name !== "table") throw new Error(`enodrive: table "${heading}" not found`);
    const [header, ...rows] = $(table).find("tr").toArray().map((tr) => $(tr).children().toArray().map(text));
    if (!header || header.length < 2 || rows.length !== NETWORKS.length) throw new Error(`enodrive: table "${heading}" has an unknown format`);

    const periods = header.slice(1).map((title) => {
      const m = title.match(/^Preis (?:vom (.+?) bis zum (.+)|ab dem (.+))$/);
      if (!m) throw new Error(`enodrive: cannot read period "${title}"`);
      return { from: germanDate((m[1] ?? m[3])!), to: m[2] ? germanDate(m[2]) : null };
    });
    const end = periods.at(-1)!.to;
    if (end && end < today) throw new NeedsReview(`enodrive: prices expired on ${end}`);

    return periods.map(({ from }, i) => ({
      valid_from: from,
      base_fee: null,
      energy: NETWORKS.map(([label, rule]) => {
        const row = rows.find((r) => r[0] === label);
        const price = row?.[i + 1]?.match(/^(\d+,\d+) ct€\/kWh INKL\. MWST\.$/);
        if (!price || row!.length !== header.length) throw new Error(`enodrive: price for "${label}" not found`);
        return { price: parseAmount(`${price[1]} ct`), precision: "exact", ...rule };
      }),
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
      notes: "Applies at the public Chargy and SuperChargy stations, where each charging service provider sets its own price.",
    }));
  };
  return [
    { id: "enodrive-registered", provider: "enodrive", name: "enodrive", kind: "registered", versions: versions("Unsere Tarife (Chargy und SuperChargy)") },
    { id: "enodrive-adhoc", provider: "enodrive", name: "Ad hoc", kind: "adhoc", versions: versions("Unsere Tarife in Luxemburg ad hoc Zahlung") },
  ];
}

export const enodrive: Provider = {
  id: "enodrive", name: "enodrive (Chargy, SuperChargy)", url,
  load: async (fetchText, today) => parseEnodrive(await fetchText(url), today),
};
