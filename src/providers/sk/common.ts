import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, type Provider } from "../../util.ts";

/** The pages often state the unit in a heading or in an unusual spelling, so only the number is passed. */
export const eur = (number: string) => parseAmount(`${number} €`);

type Version = ParsedTariff["versions"][number];
export type Energy = Version["energy"][number];
type Terms = Omit<Version, "source" | "valid_from"> & { valid_from?: string | null };

export const exact = (number: string, rule: Omit<Energy, "price" | "price_max" | "precision">): Energy =>
  ({ price: eur(number), precision: "exact", ...rule });

export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind">, url: string, terms: Terms, method: Version["source"]["method"] = "scraped",
): ParsedTariff => ({ ...meta, versions: [{ ...terms, valid_from: terms.valid_from ?? null, source: { url, method } }] });

export const simple = (id: string, name: string, url: string, parse: (text: string) => ParsedTariff[], dataUrl = url): Provider => ({
  id, name, url, load: async (fetchText) => parse(await fetchText(dataUrl, "sk")),
});
