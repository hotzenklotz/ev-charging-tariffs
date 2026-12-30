import * as cheerio from "cheerio";
import { CURRENCIES, type Currency } from "./country.ts";
import type { EnergyPrice, ParsedTariff } from "./schema.ts";

/** The source changed in a way that needs a human to look at it. */
export class NeedsReview extends Error {}

/** `language` is sent as accept-language, "de" by default. */
export type FetchText = (url: string, language?: string) => Promise<string>;

export interface Provider {
  id: string;
  name: string;
  url: string;
  load(fetchText: FetchText, today: string): Promise<ParsedTariff[]>;
}

export const fetchText: FetchText = async (url, language = "de") => {
  for (let attempt = 1; ; attempt++) {
    let refused = false;
    try {
      const res = await fetch(url, {
        headers: { "user-agent": "ev-charging-tariffs-bot/0.1", "accept-language": language },
        signal: AbortSignal.timeout(30_000),
      });
      // The site has answered with a refusal, so asking again is pointless and impolite.
      refused = res.status >= 400 && res.status < 500;
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.text();
    } catch (err) {
      if (refused || attempt === 3) {
        const cause = err instanceof Error && err.cause instanceof Error ? ` (${err.cause.message})` : "";
        throw new Error(`${err instanceof Error ? err.message : err}${cause}`, { cause: err });
      }
      await new Promise((r) => setTimeout(r, attempt * 3000));
    }
  }
};

const escaped = (names: readonly string[]) => names.map((n) => n.replace(".", "\\.")).join("|");

/**
 * Reads "0,54 €/kWh", "€11.99", "58 Cent", "3,79 kr. pr. kWh", "CHF 0,75", "1 219,50 CZK" and returns the amount in the
 * given currency. Anything else is an error, including other currencies, qualifiers such as "ab" and other units,
 * so that they are never dropped silently.
 */
export function parseAmount(text: string, currency: Currency = "EUR"): number {
  const { major, minor, scale } = CURRENCIES[currency];
  const m = squash(text).match(new RegExp(
    `^((?:${escaped(major)}) ?)?(\\d{1,3}(?: \\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?) ?(${escaped([...major, ...minor])})?(?: ?(?:/|je|pr\\.|pro|per|par|za) ?kWh)?$`,
  ));
  if (!m || !m[1] === !m[3]) throw new Error(`No unambiguous ${currency} amount: "${squash(text)}"`);
  // Nobody states a thousandth of a forint or an Icelandic króna, so "1.190 Ft" is more than a thousand.
  const number = scale > 100 ? m[2]!.replace(/\.(?=\d{3}$)/, "") : m[2]!;
  const value = Number(number.replaceAll(" ", "").replace(",", "."));
  return (minor as readonly string[]).includes(m[3] ?? "") ? value / 100 : value;
}

/** Like parseAmount, but also accepts "ab 0,44 €", "0,48 – 0,60 €/kWh", "0,52-0,62 €" and "0,44 € oder 0,49 €". */
export function parsePrice(text: string, currency: Currency = "EUR"): Pick<EnergyPrice, "price" | "price_max" | "precision"> {
  const from = squash(text).match(/^(?:ab|fra|od|vanaf|dès|à partir de) (.*)$/i);
  if (from) return { price: parseAmount(from[1]!, currency), precision: "from" };
  const [low, high, ...rest] = squash(text).split(/ ?(?:–|-|oder) ?/);
  if (high === undefined) return { price: parseAmount(low!, currency), precision: "exact" };
  if (rest.length) throw new Error(`No unambiguous price range: "${squash(text)}"`);
  // In "0,48 – 0,60 €" the currency of the second amount also applies to the first.
  const price = parseAmount(/^[\d.,]+$/.test(low!) ? `${low} ${currency}` : low!, currency);
  return { price, price_max: parseAmount(high, currency), precision: "range" };
}

/** Rounds away floating point noise after calculating with prices. */
export const cents = (value: number) => Math.round(value * 100) / 100;

export const AC = { current: "AC", power_kw: { up_to: 22 } } as const;
export const DC_BELOW_150 = { current: "DC", power_kw: { below: 150 } } as const;
export const DC_FROM_150 = { current: "DC", power_kw: { at_least: 150 } } as const;

export const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** "1. September 2026" or "01.09.2026" as ISO date */
export function germanDate(text: string): string {
  const m = text.match(/^(\d{1,2})\. ?(\d{1,2}|\p{L}+)[. ] ?(\d{4})$/u);
  const month = m && (Number(m[2]) || MONTHS.indexOf(m[2]!) + 1);
  if (!month) throw new Error(`Cannot read date "${text}"`);
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
}

/** Visible text of a page. Unlike cheerio's text(), adjacent elements are separated by a space. */
export function pageText(html: string): string {
  const $ = cheerio.load(html);
  $("script,style,svg,noscript").remove();
  const text = cheerio.load(($("body").html() ?? "").replace(/<[^>]+>/g, " ")).root().text();
  return squash(text.replace(/\u00ad/g, "").replace(/\u2011/g, "-"));
}

/** Returns the groups of the pattern, which must match. `what` names the missing part in the error. */
export function find(text: string, pattern: RegExp, what: string): string[] {
  const m = text.match(pattern);
  if (!m) throw new Error(`${what} not found`);
  return m.slice(1);
}

export const squash = (text: string) => text.replace(/\s+/g, " ").trim();

export const localDate = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
export const berlinDate = (at: Date) => localDate(at, "Europe/Berlin");

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
