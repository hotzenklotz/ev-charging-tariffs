import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { parseAmount } from "../../util.ts";

type Version = ParsedTariff["versions"][number];

/** Like parseAmount, but also reads the Finnish "snt" (cents). */
export const euros = (text: string) => parseAmount(text.replace(/snt/, "ct"));

export const exact = (price: string, rule: Pick<EnergyPrice, "current" | "power_kw" | "time">): EnergyPrice =>
  ({ price: euros(price), precision: "exact", ...rule });

export const tariff = (
  meta: Omit<ParsedTariff, "versions">, url: string, version: Omit<Version, "source" | "valid_from" | "base_fee"> & Partial<Version>,
  method: Version["source"]["method"] = "scraped",
): ParsedTariff => ({ ...meta, versions: [{ valid_from: null, base_fee: null, source: { url, method }, ...version }] });
