import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { parseAmount, type Provider } from "../../util.ts";

type Version = ParsedTariff["versions"][number];

export const exact = (price: string | number, rule: Pick<EnergyPrice, "current" | "power_kw" | "time">): EnergyPrice =>
  ({ price: typeof price === "number" ? price : parseAmount(price), precision: "exact", ...rule });

/** None of the pages states a base fee. */
export const tariff = (
  meta: Omit<ParsedTariff, "versions">, url: string, terms: Pick<Version, "energy" | "blocking_fee" | "notes">,
): ParsedTariff => ({ ...meta, versions: [{ valid_from: null, base_fee: null, source: { url, method: "scraped" }, ...terms }] });

/** A provider with a single page in Estonian */
export const simple = (id: string, name: string, url: string, parse: (html: string) => ParsedTariff[]): Provider => ({
  id, name, url, load: async (fetchText) => parse(await fetchText(url, "et")),
});
