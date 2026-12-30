import * as cheerio from "cheerio";
import { addDays, MONTHS, NeedsReview, parsePrice, squash, type FetchText } from "../../../util.ts";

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

export const chargeCardsUrl = "https://einfacheauto.de/ladekarten";

const NUMBERS = ["price_ac", "price_dc", "price_roaming_ac", "price_roaming_dc", "monthly_base_fee"] as const;
export type ChargeCard = { slug: string; full_name: string } & Record<(typeof NUMBERS)[number], number>;

/**
 * Reads the charge cards from the data embedded in the comparison page. It has the form
 * `(function(a,b,…){… price_ac:a …}("0.00",2,…))`. It is only read as text, never executed.
 */
export function chargeCards(html: string): ChargeCard[] {
  const m = html.match(/window\.__NUXT__=\(function\(([^)]*)\)\{([\s\S]*?)\}\(([\s\S]*?)\)\);?<\/script>/);
  if (!m) throw new Error("einfacheauto: charge card data not found");
  const string = String.raw`"(?:[^"\\]|\\.)*"`;
  const args = [...m[3]!.matchAll(new RegExp(`${string}|[^,]+`, "g"))].map((a) => a[0]);
  const names = m[1]!.split(",");
  if (args.length !== names.length) throw new Error("einfacheauto: charge card data has an unknown format");
  const variables = new Map(names.map((n, i) => [n, args[i]!]));

  return [...m[2]!.matchAll(/\{manufacturer:.*?num_charging_points_eu:/gs)].map(([card]) => {
    const value = (key: string): unknown => {
      const raw = card.match(new RegExp(`[,{]${key}:(${string}|[\\w$.]+)`))?.[1];
      const literal = raw === undefined ? undefined : variables.get(raw) ?? raw;
      return literal?.startsWith('"') || /^[\d.]+$/.test(literal ?? "") ? JSON.parse(literal!) : undefined;
    };
    const number = (key: string) => {
      const n = Number(value(key) ?? NaN);
      if (Number.isNaN(n)) throw new Error(`einfacheauto: cannot read ${key}`);
      return n;
    };
    return {
      slug: String(value("slug")), full_name: String(value("full_name")),
      ...Object.fromEntries(NUMBERS.map((k) => [k, number(k)])) as Record<(typeof NUMBERS)[number], number>,
    };
  });
}
