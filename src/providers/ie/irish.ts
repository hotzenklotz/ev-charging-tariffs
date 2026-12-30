import * as cheerio from "cheerio";
import type { ParsedTariff, Terms, TimeWindow } from "../../schema.ts";
import { squash } from "../../util.ts";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2nd November 2026" or "7 December 2026" as ISO date */
export function englishDate(text: string): string {
  const m = text.match(/^(\d{1,2})(?:st|nd|rd|th)? (\p{L}+) (\d{4})$/u);
  const month = m && MONTHS.indexOf(m[2]!) + 1;
  if (!month) throw new Error(`Cannot read date "${text}"`);
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
}

/** Reads "10pm-7am", "12am – 5am", "7am to midnight" and "9pm to 7am". */
export function window(text: string): TimeWindow {
  const clock = (t: string) => {
    const m = t.match(/^(?:([1-9]|1[0-2])(am|pm)|midnight)$/);
    if (!m) throw new Error(`Cannot read time window "${text}"`);
    return `${String(m[1] ? Number(m[1]) % 12 + (m[2] === "pm" ? 12 : 0) : 0).padStart(2, "0")}:00`;
  };
  const [from, to, ...rest] = text.split(/ ?[–-] ?| to /);
  if (!from || !to || rest.length) throw new Error(`Cannot read time window "${text}"`);
  return { from: clock(from), to: clock(to) };
}

/** The rest of the day */
export const outside = ({ from, to }: TimeWindow): TimeWindow => ({ from: to, to: from });

/** Returns a function that reads the cell of a row and a column by their labels. */
export function table($: cheerio.CheerioAPI, el: ReturnType<cheerio.CheerioAPI>, what: string) {
  if (el.length !== 1) throw new Error(`${what}: price table not found unambiguously`);
  // A space between adjacent elements, unlike text()
  const text = (cell: Parameters<cheerio.CheerioAPI>[0]) =>
    squash(cheerio.load(($(cell as never).html() ?? "").replace(/<[^>]+>/g, " ")).root().text())
      .replaceAll("( ", "(").replaceAll(" )", ")");
  const [head, ...rows] = el.find("tr").toArray().map((tr) => $(tr).find("th,td").toArray().map(text));
  return (row: string, column: string): string => {
    const columns = head!.flatMap((name, i) => (name === column ? [i] : []));
    const matches = rows.filter((cells) => cells[0] === row && cells.length === head!.length);
    if (columns.length !== 1 || matches.length !== 1) throw new Error(`${what}: "${row}" for "${column}" not found unambiguously`);
    return matches[0]![columns[0]!]!;
  };
}

/** A tariff with a single version. Fields that are not given have no date, no base fee and an unknown blocking fee. */
export function tariff(
  meta: Omit<ParsedTariff, "versions">,
  terms: Pick<Terms, "energy" | "source"> & Partial<ParsedTariff["versions"][number]>,
): ParsedTariff {
  return { ...meta, versions: [{ valid_from: null, base_fee: null, blocking_fee: { status: "unknown" }, ...terms }] };
}
