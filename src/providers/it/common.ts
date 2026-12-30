import type { FeeRule, ParsedTariff } from "../../schema.ts";
import { parseAmount, type FetchText, type Provider } from "../../util.ts";

export { find } from "../../util.ts";

type Version = ParsedTariff["versions"][number];
type Rule = Omit<Version["energy"][number], "price" | "price_max" | "precision">;

export const DC = { current: "DC" } as const;
/** Source of a pattern for an amount in euros */
export const EURO = String.raw`(\d+[.,]\d+ ?€)`;

export const exact = (price: string, rule: Rule) => ({ price: parseAmount(price), precision: "exact" as const, ...rule });

/** For two power classes whose limit the operator does not state */
export const range = (low: string, high: string, rule: Rule) =>
  ({ price: parseAmount(low), price_max: parseAmount(high), precision: "range" as const, ...rule });

/** Idle fee that starts an hour after the end of charging */
export const idleFee = (perMinute: string, rule: Pick<FeeRule, "current" | "power_kw" | "time">): FeeRule =>
  ({ per_minute: parseAmount(perMinute), after_minutes: 60, after_charging: true, max: null, ...rule });

export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind" | "eligibility">, url: string, terms: Omit<Version, "source" | "valid_from">,
): ParsedTariff => ({
  ...meta, versions: [{ ...terms, valid_from: null, source: { url, method: "scraped" } }],
});

/** Provider whose parser needs one or more pages, in the given order */
export const provider = (
  id: string, name: string, urls: [string, ...string[]], parse: (...html: string[]) => ParsedTariff[],
): Provider => ({
  id, name, url: urls[0],
  load: async (fetchText: FetchText) => parse(...await Promise.all(urls.map((u) => fetchText(u, "it")))),
});
