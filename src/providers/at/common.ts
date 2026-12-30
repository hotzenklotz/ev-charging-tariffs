import type { EnergyPrice, FeeRule, ParsedTariff } from "../../schema.ts";
import { parseAmount, type Provider } from "../../util.ts";

export const AC = { current: "AC" } as const;
export const DC = { current: "DC" } as const;

/** Prices as they are written on the pages, for use in patterns */
export const EURO = String.raw`(\d+,\d+ ?(?:€|EUR|Euro))`;
export const KWH = String.raw`(\d+,\d+ ?(?:€|EUR|ct|Cent) ?/ ?kWh)`;

type Rule = Pick<EnergyPrice, "current" | "power_kw" | "session_fee">;

/** Rounded because 38,30 ct / 100 is not exactly 0.383. */
export const exact = (price: string, rule: Rule): EnergyPrice =>
  ({ price: Math.round(parseAmount(price) * 1e4) / 1e4, precision: "exact", ...rule });

/** "ab der 241. Minute" means that 240 minutes are free */
export const free = (minute: string) => Math.floor(Number(minute) / 10) * 10;

export const fee = (
  rule: Pick<FeeRule, "current" | "power_kw" | "time">, perMinute: string, afterMinutes: number, max: number | null = null,
): FeeRule => ({ ...rule, per_minute: parseAmount(perMinute), after_minutes: afterMinutes, max });

export const applies = (...rules: FeeRule[]) => ({ status: "applies" as const, rules });
export const unknown = { status: "unknown" as const };

/** null for "0,00 €" */
export function monthly(text: string): { amount: number; per: "month" } | null {
  const amount = parseAmount(text);
  return amount ? { amount, per: "month" } : null;
}

export function find(text: string, pattern: string | RegExp, what: string): string[] {
  const m = text.match(pattern);
  if (!m) throw new Error(`${what} not found`);
  return m.slice(1);
}

type Terms = Omit<ParsedTariff["versions"][number], "source" | "valid_from"> & { valid_from?: string };
export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind" | "eligibility">, url: string, terms: Terms,
): ParsedTariff => ({
  ...meta,
  versions: [{ ...terms, valid_from: terms.valid_from ?? null, source: { url, method: "scraped" } }],
});

export const simple = (id: string, name: string, url: string, parse: (html: string) => ParsedTariff[]): Provider => ({
  id, name, url, load: async (fetchText) => parse(await fetchText(url)),
});
