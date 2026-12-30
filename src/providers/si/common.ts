import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, type Provider } from "../../util.ts";

/** The pages often state the unit in a heading or in an unusual spelling, so only the number is passed. */
export const eur = (number: string) => parseAmount(`${number} €`);

type Version = ParsedTariff["versions"][number];
type Energy = Version["energy"][number];
type Terms = Omit<Version, "source" | "valid_from"> & { valid_from?: string };

export const exact = (number: string, rule: Omit<Energy, "price" | "price_max" | "precision">): Energy =>
  ({ price: eur(number), precision: "exact", ...rule });

export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind" | "eligibility">, url: string, terms: Terms,
): ParsedTariff => ({ ...meta, versions: [{ ...terms, valid_from: terms.valid_from ?? null, source: { url, method: "scraped" } }] });

/** `parse` receives the pages in the order of `urls`, the first one is shown as the provider's page. */
export const provider = (
  id: string, name: string, urls: [string, ...string[]], parse: (...pages: string[]) => ParsedTariff[],
): Provider => ({
  id, name, url: urls[0],
  load: async (fetchText) => parse(...await Promise.all(urls.map((u) => fetchText(u, "sl")))),
});
