import type { ParsedTariff } from "../../schema.ts";
import { addDays, find, NeedsReview, pageText, parsePrice, type Provider } from "../../util.ts";
import { tariff } from "./british.ts";

// The website of bp pulse rejects bots. The Motability Scheme lists its prices for drivers.
const url = "https://www.motability.co.uk/whats-available/electric-cars/charging/bp-pulse";
const MAX_AGE_DAYS = 180;

const SPEEDS = [
  { label: "Standard (<8kW)", rule: { current: "AC", power_kw: { below: 8 } } },
  { label: "Standard Plus (8-49kW)", rule: { current: "AC", power_kw: { at_least: 8, below: 50 } } },
  { label: "Rapid/Ultra rapid (>50kW)", rule: { current: "DC" } },
] as const;

/** The visible page has no date, but the data embedded in it states when each price entry was last edited. */
function lastEdited(html: string): string {
  const entries = html.replaceAll('\\"', '"').split('"type":"Entry"').slice(1).filter((e) => /Subscribers: \d+p/.test(e));
  const dates = entries.map((e) => find(e, /"updatedAt":"(\d{4}-\d\d-\d\d)T/, "bp pulse: date of a price")[0]!);
  if (dates.length !== SPEEDS.length) throw new Error("bp pulse: dates of the prices not found");
  return dates.sort()[0]!;
}

export function parseBppulse(html: string, today: string): ParsedTariff[] {
  const edited = lastEdited(html);
  if (addDays(edited, MAX_AGE_DAYS) < today) throw new NeedsReview(`bp pulse: prices at Motability were last edited on ${edited}`);
  const text = pageText(html);
  const amount = String.raw`(\d+p(?: to \d+p)?)`;
  const rows = SPEEDS.map(({ label, rule }) => {
    const escaped = label.replace(/[()/]/g, "\\$&");
    const [app, guest] = find(text, new RegExp(
      String.raw`${escaped} (?:(?!Subscribers:).)*?Tariffs \(per kWh\) Subscribers: ${amount} Pay as you go: ${amount} Contactless/guests: ${amount}(?= |$)(?! to)`),
      `bp pulse: prices of "${label}"`).slice(1).map((a) => ({ ...parsePrice(a.replace(" to ", " - "), "GBP"), ...rule }));
    return { app: app!, guest: guest! };
  });
  const common = { source: { url, method: "third_party" as const }, notes: "Ranges depend on the location." };
  return [
    tariff({ id: "bppulse-app", provider: "bppulse", name: "Pay as you go", kind: "registered" }, { ...common, energy: rows.map((r) => r.app) }),
    tariff({ id: "bppulse-adhoc", provider: "bppulse", name: "Contactless / guest", kind: "adhoc" }, { ...common, energy: rows.map((r) => r.guest) }),
  ];
}

export const bppulse: Provider = {
  id: "bppulse", name: "bp pulse", url: "https://www.bppulse.com/en-gb",
  load: async (fetchText, today) => parseBppulse(await fetchText(url, "en"), today),
};
