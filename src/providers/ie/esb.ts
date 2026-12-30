import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, squash, type Provider } from "../../util.ts";
import { englishDate, outside, table, tariff, window } from "./irish.ts";

const url = "https://esb.ie/what-we-do/ecars/price-plans";

const STANDARD = { power_kw: { up_to: 48 } } as const;
const FAST = { current: "DC", power_kw: { at_least: 49 } } as const;
const ROWS = {
  standard: "Standard Charging - up to 48kW, €/kWh",
  standardNight: "Standard Charging (off-peak 9pm to 7am) - up to 48kW, €/kWh",
  fast: "Fast & High-Power Charging (DC) - 50kW and above €/kWh",
  fastNight: "Fast & High-Power Charging (DC) - 49kW and above €/kWh (off-peak 9pm to 7am)",
};
const night = window("9pm to 7am");

export function parseEsb(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  // The page also has a table for Northern Ireland.
  const terms = $(".accordion-item").filter((_, e) => squash($(e).find(".accordion-header").text()) === "Pricing Terms (Ireland)");
  const cell = table($, terms.find("table"), "ESB");
  const conditions = pageText(terms.html() ?? "");
  find(conditions, /All prices are inclusive of VAT/, "ESB: statement on VAT");
  find(conditions, /Standard Charge Points have a power output greater than 0 kW and up to 48 kW\. Fast and High-Power Charge points have a power output greater than 49 kW/, "ESB: power classes");
  const [since] = find(conditions, /These Price Plan Terms and Conditions are valid from (\d+\w* \p{L}+ \d{4})/u, "ESB: effective date");
  const [plans] = find(pageText(html), /(Price Plans - Ireland .*?) Price Plans - Northern Ireland/, "ESB: price plans for Ireland");

  const parse = (column: string, meta: Omit<ParsedTariff, "versions" | "provider">, advertised: string) => {
    const read = (row: string) => parseAmount(cell(row, column));
    const energy = ([[ROWS.standard, ROWS.standardNight, STANDARD], [ROWS.fast, ROWS.fastNight, FAST]] as const).flatMap(([row, nightRow, rule]) => {
      const [day, offPeak] = [read(row), read(nightRow)];
      if (day === offPeak) return [{ price: day, precision: "exact" as const, ...rule }];
      return [
        { price: day, precision: "exact" as const, ...rule, time: outside(night) },
        { price: offPeak, precision: "exact" as const, ...rule, time: night },
      ];
    });
    const fee = cell("Monthly fee", column);
    const base_fee = fee === "n/a" ? null : { amount: parseAmount(fee), per: "month" as const };
    const [per, hours, minutes, max] = find(cell("Overstay fee", column),
      /^(€\d+\.\d+) per minute after (\d+) hours on Standard Chargers \1 per minute after (\d+) ?mins on Fast & High Power Chargers Maximum overstay fee: (€\d+\.\d+)$/,
      "ESB: overstay fee");
    // The plans at the top of the page must state the same amounts as the terms.
    const distinct = (amounts: number[]) => [...new Set(amounts)].sort().join();
    const amounts = find(plans!, new RegExp(advertised), `ESB: plan "${column}"`).map((a) => parseAmount(a));
    if (distinct(amounts) !== distinct([...(base_fee ? [base_fee.amount] : []), ...energy.map((e) => e.price)])) throw new Error(`ESB: contradictory prices for "${column}"`);
    return tariff({ ...meta, provider: "esb" }, {
      valid_from: englishDate(since!), base_fee, energy,
      blocking_fee: { status: "applies", rules: [
        { ...STANDARD, per_minute: parseAmount(per!), after_minutes: Number(hours) * 60, max: parseAmount(max!) },
        { ...FAST, per_minute: parseAmount(per!), after_minutes: Number(minutes), max: parseAmount(max!) },
      ] },
      source: { url, method: "scraped" },
    });
  };
  const rates = String.raw`Standard charging \(up to 48kW\) (€\S+)/kWh Fast & High-Power charging \(49kW\+\) (€\S+)/kWh`;
  return [
    parse("Pay-As-You-Go", { id: "esb-payg", name: "Pay As You Go", kind: "registered" }, `Pay As You Go No monthly subscription\\. .{0,60}? ${rates}`),
    parse("Charge Lite", { id: "esb-charge-lite", name: "Charge Lite", kind: "subscription" }, `Charge Lite (€\\S+) per month .{0,60}? ${rates}`),
    parse("Charge Smart", { id: "esb-charge-smart", name: "Charge Smart", kind: "subscription" },
      String.raw`Charge Smart (€\S+) per month .{0,60}? Off-peak Standard charging \(up to 48kW\) (€\S+)/kWh Off-peak Fast & High-Power charging \(49kW\+\) (€\S+)/kWh ` +
      String.raw`.{0,120}?rates 9pm - 7am On-peak rates: Standard - (€\S+) \| Fast - (€\S+) /kWh`),
    parse("One Time Payment / Contactless", { id: "esb-adhoc", name: "Contactless", kind: "adhoc" },
      String.raw`Contactless charging rates: • Standard charging: (€\S+)/kWh • Fast and High-Power charging: (€\S+)/kWh`),
  ];
}

export const esb: Provider = {
  id: "esb", name: "ESB ecars", url,
  load: async (fetchText) => parseEsb(await fetchText(url, "en")),
};
