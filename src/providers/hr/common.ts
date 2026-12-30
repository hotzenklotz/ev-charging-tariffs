import type { ParsedTariff } from "../../schema.ts";
import { find, parseAmount } from "../../util.ts";

/** The pages often state the unit in a heading or in an unusual spelling, so only the number is passed. */
export const eur = (number: string) => parseAmount(`${number} €`);

const MONTHS = ["siječnja", "veljače", "ožujka", "travnja", "svibnja", "lipnja", "srpnja", "kolovoza", "rujna", "listopada", "studenoga", "prosinca"];

/** "1.4.2025" or "1. studenoga 2025" as ISO date */
export function croatianDate(text: string): string {
  const [day, month, year] = find(text, /^(\d{1,2})\. ?(\d{1,2}(?=\.)|\p{L}+)\.? ?(\d{4})$/u, `Date in "${text}"`);
  const number = Number(month) || MONTHS.indexOf(month!) + 1;
  if (!number) throw new Error(`Cannot read date "${text}"`);
  return `${year}-${String(number).padStart(2, "0")}-${day!.padStart(2, "0")}`;
}

type Version = ParsedTariff["versions"][number];
type Energy = Version["energy"][number];
type Terms = Omit<Version, "source" | "valid_from"> & { valid_from?: string };

export const exact = (number: string, rule: Omit<Energy, "price" | "price_max" | "precision">): Energy =>
  ({ price: eur(number), precision: "exact", ...rule });

export const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind">, url: string, { valid_from, ...terms }: Terms,
): ParsedTariff => ({ ...meta, versions: [{ ...terms, valid_from: valid_from ?? null, source: { url, method: "scraped" } }] });

/** Rows of a semicolon separated file. Croatian retailers have to publish their price lists in this form. */
export const readCsv = (csv: string) =>
  csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/).map((line) => line.split(";").map((cell) => cell.trim()));
