import type { ParsedTariff } from "../../schema.ts";
import { cents, parseAmount, parsePrice, type Provider } from "../../util.ts";

export const chf = (text: string) => parseAmount(text, "CHF");
export const chfPrice = (text: string) => parsePrice(text, "CHF");
export const chfRange = (low: string, high: string, surcharge = 0) => ({
  price: cents(chf(low) + surcharge), price_max: cents(chf(high) + surcharge), precision: "range" as const,
});

export function find(text: string, pattern: RegExp, what: string): string[] {
  const m = text.match(pattern);
  if (!m) throw new Error(`${what} not found`);
  return m.slice(1);
}

type Terms = Omit<ParsedTariff["versions"][number], "valid_from" | "source"> & { valid_from?: string };
/** Tariff with a single version, `method` is "scraped" by default */
export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind" | "eligibility">,
  url: string, terms: Terms, method: "scraped" | "third_party" = "scraped",
): ParsedTariff => ({ ...meta, versions: [{ ...terms, valid_from: terms.valid_from ?? null, source: { url, method } }] });

export const simple = (id: string, name: string, url: string, parse: (html: string) => ParsedTariff[]): Provider => ({
  id, name, url, load: async (fetchText) => parse(await fetchText(url)),
});
