/** The source changed in a way that needs a human to look at it. */
export class NeedsReview extends Error {}

export type FetchText = (url: string) => Promise<string>;

export interface Provider {
  id: string;
  name: string;
  url: string;
  load(fetchText: FetchText, today: string): Promise<import("./schema.ts").ParsedTariff[]>;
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
      if (attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, attempt * 3000));
    }
  }
};

/** Reads exactly one amount from "0,54 €/kWh", "€11.99" etc.; anything else is an error. */
export function parseAmount(text: string): number {
  const found = text.match(/\d+(?:[.,]\d+)?/g);
  if (found?.length !== 1 || !/€|EUR/.test(text)) throw new Error(`No unambiguous euro amount: "${text.trim()}"`);
  return Number(found[0].replace(",", "."));
}

export const squash = (text: string) => text.replace(/\s+/g, " ").trim();

export const berlinDate = (at: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
