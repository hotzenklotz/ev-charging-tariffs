import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, type Provider } from "../../util.ts";

export type Energy = ParsedTariff["versions"][number]["energy"][number];
type Terms = { energy: Energy[]; valid_from?: string | null; monthly?: number; notes?: string };

export const nok = (text: string) => parseAmount(text, "NOK");
export const exact = (price: string, rule: Omit<Energy, "price" | "price_max" | "precision">): Energy => ({ price: nok(price), precision: "exact", ...rule });

/** None of the pages states a blocking fee, so it is always unknown. */
export const tariff = (
  provider: string, suffix: string, name: string, kind: ParsedTariff["kind"], url: string, ...versions: Terms[]
): ParsedTariff => ({
  id: `${provider}-${suffix}`, provider, name, kind,
  versions: versions.map(({ energy, valid_from = null, monthly, notes }) => ({
    valid_from,
    base_fee: monthly === undefined ? null : { amount: monthly, per: "month" },
    energy,
    blocking_fee: { status: "unknown" },
    source: { url, method: "scraped" },
    ...(notes ? { notes } : {}),
  })),
});

/** A provider with a single page in Norwegian. */
export const simple = (id: string, name: string, url: string, parse: (html: string, today: string) => ParsedTariff[]): Provider => ({
  id, name, url, load: async (fetchText, today) => parse(await fetchText(url, "nb"), today),
});

const MONTHS = ["jan", "feb", "mar", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "des"];

/** "16. september 2026" or "1. jan. 2027" as ISO date */
export function norwegianDate(text: string): string {
  const m = text.match(/^(\d{1,2})\. (\p{L}{3})\p{L}*\.? (\d{4})$/u);
  const month = m ? MONTHS.indexOf(m[2]!.toLowerCase()) + 1 : 0;
  if (!m || !month) throw new Error(`Cannot read date "${text}"`);
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
}
