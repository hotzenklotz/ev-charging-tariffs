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

/** Reads exactly one amount from "0,54 €/kWh", "€11.99", "58 Cent/kWh" etc.; anything else is an error. Returns EUR. */
export function parseAmount(text: string): number {
  const found = text.match(/\d+(?:[.,]\d+)?/g);
  const cents = /\bCent\b/.test(text);
  if (found?.length !== 1 || cents === /€|EUR|Euro/.test(text)) throw new Error(`No unambiguous euro amount: "${text.trim()}"`);
  const value = Number(found[0].replace(",", "."));
  return cents ? value / 100 : value;
}

/** Like parseAmount, but also accepts two amounts such as "0,48 – 0,60 €/kWh" or "0,44 € oder 0,49 €". */
export function parsePrice(text: string): Pick<EnergyPrice, "price" | "price_max" | "precision"> {
  const parts = text.split(/\s*(?:–|oder)\s*/);
  if (parts.length === 1) return { price: parseAmount(text), precision: "exact" };
  if (parts.length !== 2) throw new Error(`No unambiguous price range: "${text.trim()}"`);
  const [price, price_max] = parts.map((p) => parseAmount(/€|EUR/.test(p) ? p : `${p} €`));
  return { price: price!, price_max: price_max!, precision: "range" };
}

export const AC = { current: "AC", power_kw: { up_to: 22 } } as const;
export const DC_BELOW_150 = { current: "DC", power_kw: { below: 150 } } as const;
export const DC_FROM_150 = { current: "DC", power_kw: { at_least: 150 } } as const;

export const squash = (text: string) => text.replace(/\s+/g, " ").trim();

export const berlinDate = (at: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
