import * as cheerio from "cheerio";
import { addDays, germanDate, NeedsReview, parseAmount, parsePrice, squash } from "../../../util.ts";

/** Monthly updated comparison. Used for providers whose own website cannot be read. */
export const adacUrl = "https://www.adac.de/rund-ums-fahrzeug/elektromobilitaet/laden/elektroauto-ladesaeulen-strompreise/";

export interface AdacTariff {
  /** Such as "4,99 €", undefined if there is none */
  baseFee: string | undefined;
  /** Price at the stations with this label, undefined if ADAC calls all prices variable */
  price(current: "AC" | "DC", label: string): ReturnType<typeof parsePrice> | undefined;
  /** All lines such as "Partnernetz: 0,49 €/kWh", without those that ADAC calls variable */
  fixedPrices(current: "AC" | "DC"): { label: string; price: ReturnType<typeof parsePrice> }[];
  /** All lines such as "Partnernetz: 0,20 €/min ab 60 Min." */
  blockingFees(): { label: string; per_minute: number; after_minutes: number }[];
}

export function parseAdac(html: string, today: string) {
  const $ = cheerio.load(html);
  $("script,style,svg").remove();
  const text = squash($("body").text());

  const m = text.match(/ADAC-Recherche; Stand: (\d+\. \p{L}+ \d{4})/u);
  if (!m) throw new Error("ADAC: date of the comparison not found");
  const asOf = germanDate(m[1]!);
  if (today > addDays(asOf, 60)) throw new NeedsReview(`ADAC: comparison has not been updated since ${asOf}`);

  return {
    text,
    tariff(name: string): AdacTariff {
      const row = $("tr").filter((_, el) => squash($(el).children().first().text()) === name);
      if (row.length !== 1) throw new Error(`ADAC: tariff "${name}" not found unambiguously`);
      const lines = (heading: string) => {
        const cell = row.children().filter((_, el) => squash($(el).children("span").first().text()) === heading);
        if (cell.length !== 1) throw new Error(`ADAC: column "${heading}" missing for "${name}"`);
        return cell.find("p").toArray().map((p) => squash($(p).text()));
      };
      const fee = lines("Grundgebühr")[0]?.match(/^(\d+(?:,\d+)? €)\/M$/)?.[1];
      if (!fee) throw new Error(`ADAC: cannot read base fee of "${name}"`);
      const energy = (current: "AC" | "DC") => lines(current === "AC" ? "AC-Laden" : "DC/HPC-Laden");
      const fixed = (all: string[]) => all.filter((l) => !/^(\w+: )?variabel/.test(l)).map((l) => {
        const m = l.match(/^([^:]+): (.+)$/);
        if (!m) throw new Error(`ADAC: cannot read "${l}" for "${name}"`);
        return { label: m[1]!, value: m[2]! };
      });
      return {
        baseFee: fee === "0 €" ? undefined : fee,
        price(current, label) {
          const all = energy(current);
          if (all.length === 1 && all[0] === "variabel") return undefined;
          const line = all.find((l) => l.startsWith(`${label}: `));
          if (!line) throw new Error(`ADAC: "${label}" missing for "${name}"`);
          // Footnotes and announcements such as "(ab 1.1.2027: 0,52 €/kWh)" are not part of today's price.
          return parsePrice(line.slice(label.length + 2).replace(/\*[¹²³]?$/, "").replace(/ \(ab (\d+)\.(\d+)\.(\d{4}): [^)]*\)$/, (all, d, mo, y) =>
            `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}` > today ? "" : all));
        },
        fixedPrices: (current) => fixed(energy(current)).map(({ label, value }) => ({ label, price: parsePrice(value) })),
        blockingFees: () => fixed(lines("Blockiergebühr")).map(({ label, value }) => {
          const m = value.match(/^(\d+,\d+ €)\/min (?:ab|nach) (\d+) Min\.$/);
          if (!m) throw new Error(`ADAC: cannot read blocking fee "${value}" of "${name}"`);
          return { label, per_minute: parseAmount(m[1]!), after_minutes: Number(m[2]) };
        }),
      };
    },
  };
}
