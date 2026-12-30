import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, type FetchText, type Provider } from "../../util.ts";

type Version = ParsedTariff["versions"][number];
type Terms = Omit<Version, "source" | "valid_from">;
type Rule = Omit<Version["energy"][number], "price" | "price_max" | "precision">;

/** Reads "0,36 €/kWh" and "desde 0,48 €/kWh" */
export function energy(text: string, rule: Rule): Version["energy"][number] {
  const from = text.match(/^desde (.*)$/);
  return { price: parseAmount(from?.[1] ?? text), precision: from ? "from" : "exact", ...rule };
}

export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind">, url: string, terms: Terms,
): ParsedTariff => ({ ...meta, versions: [{ ...terms, valid_from: null, source: { url, method: "scraped" } }] });

/** Provider whose parser needs the Spanish version of one or more pages, in the given order */
export const provider = (id: string, name: string, urls: [string, ...string[]], parse: (...html: string[]) => ParsedTariff[]): Provider => ({
  id, name, url: urls[0],
  load: async (fetchText: FetchText) => parse(...await Promise.all(urls.map((u) => fetchText(u, "es")))),
});
