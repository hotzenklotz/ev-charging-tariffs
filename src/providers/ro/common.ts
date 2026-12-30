import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, type Provider } from "../../util.ts";

/** The pages often state the unit in a heading or in an unusual spelling, so only the number is passed. */
export const ron = (number: string) => parseAmount(`${number} lei`, "RON");

type Version = ParsedTariff["versions"][number];
type Energy = Version["energy"][number];

export const exact = (number: string, rule: Omit<Energy, "price" | "price_max" | "precision">): Energy =>
  ({ price: ron(number), precision: "exact", ...rule });

/** From the lowest to the highest of several prices */
export function range(numbers: string[], rule: Omit<Energy, "price" | "price_max" | "precision"> = {}): Energy {
  const prices = numbers.map(ron);
  const [low, high] = [Math.min(...prices), Math.max(...prices)];
  return low === high ? { price: low, precision: "exact", ...rule } : { price: low, price_max: high, precision: "range", ...rule };
}

export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind">, url: string, terms: Omit<Version, "source" | "valid_from">,
): ParsedTariff => ({ ...meta, versions: [{ ...terms, valid_from: null, source: { url, method: "scraped" } }] });

/** `parse` receives the pages in the order of `urls`, the first one is shown as the provider's page. */
export const provider = (
  id: string, name: string, urls: [string, ...string[]], parse: (...pages: string[]) => ParsedTariff[],
): Provider => ({
  id, name, url: urls[0],
  load: async (fetchText) => parse(...await Promise.all(urls.map((u) => fetchText(u, "ro")))),
});
