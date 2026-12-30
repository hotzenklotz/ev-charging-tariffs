import type { ParsedTariff } from "../../schema.ts";

type Version = ParsedTariff["versions"][number];
type Terms = Omit<Version, "source" | "valid_from"> & { valid_from?: string | null };

export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind" | "eligibility">, url: string,
  { valid_from = null, ...terms }: Terms,
  method: Version["source"]["method"] = "scraped",
): ParsedTariff => ({ ...meta, versions: [{ ...terms, valid_from, source: { url, method } }] });

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "1 de janeiro de 2027" as ISO date */
export function portugueseDate(text: string): string {
  const m = text.match(/^(\d{1,2}) de (\p{L}+) de (\d{4})$/u);
  const month = m && MONTHS.indexOf(m[2]!.toLowerCase()) + 1;
  if (!month) throw new Error(`Cannot read date "${text}"`);
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
}
