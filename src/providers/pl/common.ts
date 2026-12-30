import type { ParsedTariff } from "../../schema.ts";
import { parseAmount } from "../../util.ts";

export type Energy = ParsedTariff["versions"][number]["energy"][number];
type Terms = Omit<ParsedTariff["versions"][number], "source" | "valid_from"> & { valid_from?: string };
type Meta = Pick<ParsedTariff, "id" | "provider" | "name" | "kind">;
type Method = ParsedTariff["versions"][number]["source"]["method"];

export const tariff = (meta: Meta, url: string, versions: Terms[], method: Method = "scraped"): ParsedTariff => ({
  ...meta,
  versions: versions.map((v) => ({ ...v, valid_from: v.valid_from ?? null, source: { url, method } })),
});

export const pln = (text: string) => parseAmount(text, "PLN");

export const exact = (price: string | number, rule: Omit<Energy, "price" | "price_max" | "precision">): Energy =>
  ({ price: typeof price === "number" ? price : pln(price), precision: "exact", ...rule });

/** The groups of the first match */
export function find(text: string, pattern: RegExp, what: string): string[] {
  const m = text.match(pattern);
  if (!m) throw new Error(`${what} not found`);
  return m.slice(1);
}

/** Fees stated per hour, rounded to a hundredth of a grosz */
export const perMinute = (perHour: string) => Math.round(pln(perHour) / 60 * 10000) / 10000;

const MONTHS = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];

/** "1 listopada 2026" as ISO date */
export function polishDate(text: string): string {
  const m = text.match(/^(\d{1,2}) (\p{L}+) (\d{4})$/u);
  const month = m ? MONTHS.indexOf(m[2]!) + 1 : 0;
  if (!m || !month) throw new Error(`Cannot read date "${text}"`);
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
}
