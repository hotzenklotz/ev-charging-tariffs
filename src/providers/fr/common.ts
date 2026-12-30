import type { ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount, type FetchText, type Provider } from "../../util.ts";

type Version = ParsedTariff["versions"][number];
type Terms = Omit<Version, "source" | "valid_from"> & { valid_from?: string };
type Rule = Omit<Version["energy"][number], "price" | "price_max" | "precision">;

/** Page text without "TTC" (incl. VAT), which some pages put between amount and unit */
export const frenchText = (html: string) => pageText(html).replace(/ ?\bTTC\b/g, "");

export function find(text: string, pattern: RegExp, what: string): string[] {
  const m = text.match(pattern);
  if (!m) throw new Error(`${what} not found`);
  return m.slice(1);
}

export const exact = (price: string, rule: Rule) => ({ price: parseAmount(price), precision: "exact" as const, ...rule });

export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind" | "eligibility">, url: string, terms: Terms,
): ParsedTariff => ({
  ...meta, versions: [{ ...terms, valid_from: terms.valid_from ?? null, source: { url, method: "scraped" } }],
});

/** Provider whose parser needs the French version of one or more pages, in the given order */
export const provider = (id: string, name: string, urls: [string, ...string[]], parse: (...html: string[]) => ParsedTariff[]): Provider => ({
  id, name, url: urls[0],
  load: async (fetchText: FetchText) => parse(...await Promise.all(urls.map((u) => fetchText(u, "fr")))),
});
