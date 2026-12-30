import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { pageText, parsePrice, type Provider } from "../../util.ts";

export const DC = { current: "DC" } as const;

/** A price as it is written on the pages, for use in patterns */
export const KWH = String.raw`(\d+(?:,\d+)? (?:kr/kWh|SEK/kWh|SEK per kWh))`;

type Rule = Pick<EnergyPrice, "current" | "power_kw" | "time">;
export const price = (text: string, rule: Rule): EnergyPrice => ({ ...parsePrice(text, "SEK"), ...rule });
export const from = (text: string, rule: Rule): EnergyPrice => ({ ...price(text, rule), precision: "from" });

/** Swedish consumer prices include VAT, the pages do not mention it. Prices without VAT must not slip through. */
export function consumerText(html: string): string {
  const text = pageText(html);
  if (/\bex(?:kl(?:\.|usive)?|\.)? ?moms/i.test(text)) throw new Error("Page mentions prices without VAT");
  return text;
}

type Terms = Pick<ParsedTariff["versions"][number], "energy" | "notes"> & { base_fee?: number };
export const tariff = (
  provider: string, suffix: string, name: string, kind: ParsedTariff["kind"], url: string, { base_fee, energy, notes }: Terms,
): ParsedTariff => ({
  id: `${provider}-${suffix}`, provider, name, kind,
  versions: [{
    valid_from: null,
    base_fee: base_fee === undefined ? null : { amount: base_fee, per: "month" },
    energy,
    blocking_fee: { status: "unknown" },
    source: { url, method: "scraped" },
    ...(notes ? { notes } : {}),
  }],
});

export const simple = (id: string, name: string, url: string, parse: (html: string) => ParsedTariff[]): Provider => ({
  id, name, url, load: async (fetchText) => parse(await fetchText(url, "sv")),
});
