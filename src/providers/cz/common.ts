import type { ParsedTariff } from "../../schema.ts";
import { parseAmount } from "../../util.ts";

/** The pages often state the unit in a heading or in an unusual spelling, so only the number is passed. */
export const czk = (number: string) => parseAmount(`${number} Kč`, "CZK");

export function find(text: string, pattern: RegExp, what: string): string[] {
  const m = text.match(pattern);
  if (!m) throw new Error(`${what} not found`);
  return m.slice(1);
}

/** "1. 11. 2026" as ISO date */
export function czechDate(text: string): string {
  const [day, month, year] = find(text, /^(\d{1,2})\. ?(\d{1,2})\. ?(\d{4})$/, `Date in "${text}"`);
  return `${year}-${month!.padStart(2, "0")}-${day!.padStart(2, "0")}`;
}

type Terms = Omit<ParsedTariff["versions"][number], "source" | "valid_from"> & { valid_from?: string | null };
export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind" | "eligibility">, url: string, ...versions: Terms[]
): ParsedTariff => ({
  ...meta,
  versions: versions.map((v) => ({ ...v, valid_from: v.valid_from ?? null, source: { url, method: "scraped" as const } })),
});
