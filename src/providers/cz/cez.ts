import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { NeedsReview, squash, type Provider } from "../../util.ts";
import { czechDate, czk, find, tariff } from "./common.ts";

const url = "https://futurego.cz/cs/verejne-dobijeni/cenik";

const POWER = {
  "≤ 49 kW": { up_to: 49 },
  "≤ 149 kW": { over: 49, up_to: 149 },
  "≥ 150 kW": { at_least: 150 },
};

export function parseCez(html: string, today: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const names = $("li").filter((_, e) => squash($(e).text()) === "Premium").parent().children().toArray().map((e) => squash($(e).text()));

  /** The table links its price list as a PDF, whose effective date is given in the list of downloads. */
  const effectiveDate = (href: string | undefined, name: string) => {
    const dated = (el: ReturnType<typeof $>) => squash(el.text()).match(/^Ceník platný od (.+)$/)?.[1];
    const link = $("ul a").filter((_, e) => $(e).attr("href") === href && dated($(e)) !== undefined);
    if (!href || link.length !== 1) throw new Error(`ČEZ: price list of ${name} not found`);
    const valid_from = czechDate(dated(link)!);
    const lists = link.closest("ul").find("a").toArray().map((e) => czechDate(dated($(e)) ?? ""));
    if (lists.some((d) => d > valid_from && d <= today)) throw new NeedsReview(`ČEZ: the prices of ${name} are older than the latest price list`);
    return valid_from;
  };

  return ["Basic", "Standard", "Premium", "Neregistrovaný"].map((name) => {
    const table = $(`#priceTable_${names.indexOf(name)} .priceTableDesktop`);
    if (table.length !== 1) throw new Error(`ČEZ: table of ${name} not found`);
    const text = squash(table.text());
    const [fee] = find(text,
      /^Paušální platba \(Kč\/měsíc\) Vlastní a Partnerské DS \(Kč\/kWh\) ≤ 49 kW (\d+),- .*Ceny jsou uvedeny včetně DPH/, `ČEZ: header of ${name}`);
    const price = (label: string) => find(text, new RegExp(`(?:^|\\s)${label} (?:\\d+,- )?(\\d+,\\d+) `), `ČEZ: ${name} ${label}`)[0]!;
    const [per, ...minutes] = find(text,
      /Obsazení dobíjecí stanice: (\d+) Kč\/min od (\d+)\. min\. \(≤ ?49 kW\), (\d+)\. min\. \(≤ ?149 kW\), nebo (\d+)\. min\. \(≥ ?150 kW\) minuty dobíjení, případně od 11\. minuty po ukončení dobíjení/,
      `ČEZ: blocking fee of ${name}`);
    const adhoc = name === "Neregistrovaný";
    const amount = Number(fee);
    if (adhoc && amount) throw new Error("ČEZ: unexpected base fee without registration");
    return tariff({
      id: adhoc ? "cez-adhoc" : `cez-${name.toLowerCase()}`, provider: "cez", name,
      kind: adhoc ? "adhoc" : amount ? "subscription" : "registered",
    }, url, {
      valid_from: effectiveDate(table.find("a").attr("href"), name),
      base_fee: amount ? { amount: czk(fee!), per: "month" } : null,
      energy: Object.entries(POWER).map(([label, power_kw]) => ({ price: czk(price(label)), precision: "exact", power_kw })),
      blocking_fee: {
        status: "applies",
        rules: [
          ...Object.values(POWER).map((power_kw, i) => ({ power_kw, per_minute: czk(per!), after_minutes: Number(minutes[i]) - 1, max: null })),
          { per_minute: czk(per!), after_minutes: 10, after_charging: true, max: null },
        ],
      },
      notes: "Own and partner stations.",
    });
  });
}

export const cez: Provider = {
  id: "cez", name: "ČEZ futurego", url,
  load: async (fetchText, today) => parseCez(await fetchText(url, "cs"), today),
};
