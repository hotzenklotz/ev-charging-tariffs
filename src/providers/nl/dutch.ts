import * as cheerio from "cheerio";
import { addDays, squash } from "../../util.ts";

const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

/** "1 januari 2027" as ISO date */
export function dutchDate(text: string): string {
  const m = text.match(/^(\d{1,2}) (\p{L}+) (\d{4})$/u);
  const month = m ? MONTHS.indexOf(m[2]!) + 1 : 0;
  if (!month) throw new Error(`Cannot read date "${text}"`);
  return `${m![3]}-${String(month).padStart(2, "0")}-${m![1]!.padStart(2, "0")}`;
}

/** "1 januari" without a year: the next one, or the last one if it is at most 60 days ago */
export function upcomingDate(dayAndMonth: string, today: string): string {
  const year = Number(today.slice(0, 4));
  const candidate = [year - 1, year, year + 1].map((y) => dutchDate(`${dayAndMonth} ${y}`)).find((d) => d >= addDays(today, -60));
  return candidate!;
}

/** Tables as rows of cells, a cell being the list of its lines. The first row is the header. */
export function tables(html: string): string[][][][] {
  const $ = cheerio.load(html);
  $("br").replaceWith("\n");
  return $("table").toArray().map((table) => $(table).find("tr").toArray().map((tr) =>
    $(tr).children("th,td").toArray().map((cell) => {
      const blocks = $(cell).find("p").toArray();
      return (blocks.length ? blocks : [cell]).flatMap((b) => $(b).text().split("\n")).map(squash).filter(Boolean);
    })));
}

/** "Gemeente Den Haag" as "gemeente-den-haag" */
export const slug = (text: string) =>
  text.normalize("NFD").replace(/[\p{M}'’]/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
