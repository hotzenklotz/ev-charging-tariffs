import type { ParsedTariff } from "../../schema.ts";
import { find, parseAmount, type Provider } from "../../util.ts";

/** The pages often state the unit in a heading or in an unusual spelling, so only the number is passed. */
export const huf = (number: string) => parseAmount(`${number} Ft`, "HUF");

const MONTHS = ["január", "február", "március", "április", "május", "június", "július", "augusztus", "szeptember", "október", "november", "december"];

/** "2026. 01. 17" or "2026. december 20" as ISO date */
export function hungarianDate(text: string): string {
  const [year, month, day] = find(text, /^(\d{4})\. ?(\d{2}|\p{L}+)\.? ?(\d{1,2})$/u, `Date in "${text}"`);
  const number = Number(month) || MONTHS.indexOf(month!) + 1;
  if (!number) throw new Error(`Cannot read date "${text}"`);
  return `${year}-${String(number).padStart(2, "0")}-${day!.padStart(2, "0")}`;
}

type Version = ParsedTariff["versions"][number];
type Terms = Omit<Version, "source" | "valid_from"> & { valid_from?: string; method?: Version["source"]["method"] };
export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind" | "eligibility">, url: string,
  { method = "scraped", valid_from, ...terms }: Terms,
): ParsedTariff => ({ ...meta, versions: [{ ...terms, valid_from: valid_from ?? null, source: { url, method } }] });

/** `parse` receives the pages in the order of `urls`, the first one is shown as the provider's page. */
export const provider = (
  id: string, name: string, urls: [string, ...string[]], parse: (pages: string[], today: string) => ParsedTariff[],
): Provider => ({
  id, name, url: urls[0],
  load: async (fetchText, today) => parse(await Promise.all(urls.map((u) => fetchText(u, "hu"))), today),
});
