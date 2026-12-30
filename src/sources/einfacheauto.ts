import * as cheerio from "cheerio";
import { addDays, MONTHS, NeedsReview, parsePrice, squash, type FetchText } from "../util.ts";

/** Publishes a new article with ad hoc prices every month, linked from this page. */
export const einfacheautoUrl = "https://einfacheauto.de/blog";

export function latestArticle(html: string, today: string): string {
  const articles = [...html.matchAll(/\/blog\/e-auto-ladetarife-im-([a-zä]+)-(\d{4})(?=")/g)].flatMap(([path, name, year]) => {
    const month = MONTHS.findIndex((m) => m.toLowerCase().replace("ä", "ae") === name!.replace("ä", "ae")) + 1;
    return month ? [{ path, date: `${year}-${String(month).padStart(2, "0")}-01` }] : [];
  });
  const latest = articles.sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (!latest) throw new Error("einfacheauto: no article with prices found");
  if (today > addDays(latest.date, 75)) throw new NeedsReview(`einfacheauto: no new article since ${latest.date}`);
  return `https://einfacheauto.de${latest.path}`;
}

export function parseAdhocPrice(html: string, provider: string): ReturnType<typeof parsePrice> {
  const $ = cheerio.load(html);
  const items = $("li").toArray().map((el) => squash($(el).text())).filter((t) => t.startsWith(`${provider}: `));
  if (items.length !== 1) throw new Error(`einfacheauto: "${provider}" not found unambiguously`);
  return parsePrice(items[0]!.slice(provider.length + 2).replace(/ \(siehe App\)$/, ""));
}

export const fetchAdhocPrice = async (fetchText: FetchText, provider: string, today: string) =>
  parseAdhocPrice(await fetchText(latestArticle(await fetchText(einfacheautoUrl), today)), provider);
