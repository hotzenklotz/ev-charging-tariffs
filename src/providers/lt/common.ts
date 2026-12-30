import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { parseAmount, type Provider } from "../../util.ts";

type Version = ParsedTariff["versions"][number];
type Rule = Pick<EnergyPrice, "current" | "power_kw" | "session_fee">;

export const DC = { current: "DC" } as const;

export const tariff = (
  meta: Omit<ParsedTariff, "versions">, url: string, version: Pick<Version, "energy"> & Partial<Version>,
  method: Version["source"]["method"] = "scraped",
): ParsedTariff => ({
  ...meta, versions: [{ valid_from: null, base_fee: null, blocking_fee: { status: "unknown" }, source: { url, method }, ...version }],
});

export const exact = (price: string, rule: Rule): EnergyPrice => ({ price: parseAmount(price), precision: "exact", ...rule });
export const from = (price: string, rule: Rule): EnergyPrice => ({ price: parseAmount(price), precision: "from", ...rule });
/** Without price_max if both ends are the same */
export const range = (low: number, high: number, rule: Rule): EnergyPrice =>
  low === high ? { price: low, precision: "exact", ...rule } : { price: low, price_max: high, precision: "range", ...rule };

export const simple = (id: string, name: string, url: string, parse: (html: string) => ParsedTariff[]): Provider => ({
  id, name, url, load: async (fetchText) => parse(await fetchText(url, "lt")),
});
