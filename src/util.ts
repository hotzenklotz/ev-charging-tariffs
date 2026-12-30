import * as cheerio from "cheerio";
import type { EnergyPrice, ParsedTariff } from "./schema.ts";

/** The source changed in a way that needs a human to look at it. */
export class NeedsReview extends Error {}

export type FetchText = (url: string) => Promise<string>;

export interface Provider {
  id: string;
  name: string;
  url: string;
  load(fetchText: FetchText, today: string): Promise<ParsedTariff[]>;
}

export const fetchText: FetchText = async (url) => {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": "ev-charging-tariffs-bot/0.1", "accept-language": "de" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.text();
    } catch (err) {
      if (attempt === 3) {
        const cause = err instanceof Error && err.cause instanceof Error ? ` (${err.cause.message})` : "";
        throw new Error(`${err instanceof Error ? err.message : err}${cause}`, { cause: err });
      }
      await new Promise((r) => setTimeout(r, attempt * 3000));
    }
  }
};

/**
 * Reads "0,54 €/kWh", "€11.99", "0,29 Euro", "58 Cent", "58 ct" and returns EUR. Anything else is an error,
 * including qualifiers such as "ab" or other units, so that they are never dropped silently.
 */
export function parseAmount(text: string): number {
  const m = squash(text).match(/^(€ ?)?(\d+(?:[.,]\d+)?) ?(€|Euro|Cent|ct)?(?: ?(?:\/|je) ?kWh)?$/);
  if (!m || !m[1] === !m[3]) throw new Error(`No unambiguous euro amount: "${squash(text)}"`);
  const value = Number(m[2]!.replace(",", "."));
  return m[3] === "Cent" || m[3] === "ct" ? value / 100 : value;
}

/** Like parseAmount, but also accepts "ab 0,44 €", "0,48 – 0,60 €/kWh", "0,52-0,62 €" and "0,44 € oder 0,49 €". */
export function parsePrice(text: string): Pick<EnergyPrice, "price" | "price_max" | "precision"> {
  const from = squash(text).match(/^ab (.*)$/i);
  if (from) return { price: parseAmount(from[1]!), precision: "from" };
  const [low, high, ...rest] = squash(text).split(/ ?(?:–|-|oder) ?/);
  if (high === undefined) return { price: parseAmount(low!), precision: "exact" };
  if (rest.length) throw new Error(`No unambiguous price range: "${squash(text)}"`);
  // In "0,48 – 0,60 €" the currency of the second amount also applies to the first.
  const price = parseAmount(/^[\d.,]+$/.test(low!) ? `${low} €` : low!);
  return { price, price_max: parseAmount(high), precision: "range" };
}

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

export const squash = (text: string) => text.replace(/\s+/g, " ").trim();

export const berlinDate = (at: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
