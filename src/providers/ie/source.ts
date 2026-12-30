import * as cheerio from "cheerio";
import { z } from "zod";
import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { outside, tariff, window } from "./irish.ts";

const url = "https://source-ev.com/ev-drivers/pricing-subscriptions";

const Tier = z.object({
  heading: z.string(), description: z.unknown(), price_eire: z.string(),
  tier_rate_uk: z.string(), tier_rate_eire: z.string(), tier_rate_offpeak_eire: z.string(), discount_percentage: z.literal(""),
});
const Pricing = z.object({
  categories: z.array(z.object({ name: z.string(), tiers: z.array(Tier) })), rateEire: z.string(), discountedLocations: z.array(z.unknown()).max(0),
});

/** The page shows the British prices first. Those for Ireland are in the data of the page, where the button "Ireland" finds them. */
function pricing(html: string): z.infer<typeof Pricing> {
  const $ = cheerio.load(html);
  const data = $("script").toArray().map((e) => $(e).text().match(/^self\.__next_f\.push\((\[1,".*"\])\)$/s)?.[1])
    .map((chunk) => (chunk ? String(JSON.parse(chunk)[1]) : "")).join("");
  const line = data.split("\n").filter((l) => l.includes('"rateEire":'));
  if (line.length !== 1) throw new Error("Source: price data not found unambiguously");
  const search = (node: unknown): unknown[] => {
    if (typeof node !== "object" || node === null) return [];
    return "rateEire" in node ? [node] : Object.values(node).flatMap(search);
  };
  const [found, ...rest] = search(JSON.parse(line[0]!.slice(line[0]!.indexOf(":") + 1)));
  if (!found || rest.length) throw new Error("Source: price data not found unambiguously");
  return Pricing.parse(found);
}

export function parseSource(html: string): ParsedTariff[] {
  const { categories, rateEire } = pricing(html);
  const text = pageText(html);
  find(text, /Select pricing region United Kingdom Ireland /, "Source: choice of the country");
  const [peak, offPeak] = find(text, /Peak: £ \d\.\d+ \/kWh \((\d+am – \d+am)\) Off-peak: £ \d\.\d+ \/kWh \((\d+am – \d+am)\)/, "Source: times").map(window);
  if (peak!.from !== offPeak!.to || peak!.to !== offPeak!.from) throw new Error("Source: peak and off-peak do not cover the day");
  const [contactless] = find(text, /PAYG Contactless .{0,200}? Flat rate £ (\d\.\d+) \/kWh/, "Source: visible contactless price");

  const read = (category: string, heading: string) => {
    const [tier, ...rest] = categories.filter((c) => c.name === category).flatMap((c) => c.tiers).filter((t) => t.heading === heading);
    if (!tier || rest.length) throw new Error(`Source: "${heading}" not found unambiguously`);
    return tier;
  };
  const euro = (amount: string) => parseAmount(`€${amount}`);
  const terms = (tier: z.infer<typeof Tier>, subscription: boolean) => {
    if (subscription !== (tier.price_eire !== "") || subscription !== (tier.tier_rate_offpeak_eire !== ""))
      throw new Error(`Source: unexpected fee or off-peak price for "${tier.heading}"`);
    const rule = { price: euro(tier.tier_rate_eire), precision: "exact", current: "DC" } as const;
    return {
      base_fee: subscription ? { amount: euro(tier.price_eire), per: "month" as const } : null,
      energy: subscription ? [{ ...rule, time: outside(offPeak!) }, { ...rule, price: euro(tier.tier_rate_offpeak_eire), time: offPeak! }] : [rule],
      source: { url, method: "scraped" as const },
    };
  };
  const adhoc = read("personal", "PAYG Contactless"), taxi = read("licensed-driver", "Taxi & Private Hire Plan");
  if (adhoc.tier_rate_uk !== contactless || adhoc.tier_rate_eire !== rateEire) throw new Error("Source: price data contradicts the page");
  const free = JSON.stringify(taxi.description).match(/first \d+ months free/)?.[0];
  return [
    tariff({ id: "source-adhoc", provider: "source", name: "PAYG Contactless", kind: "adhoc" }, terms(adhoc, false)),
    tariff({ id: "source-entry", provider: "source", name: "Entry", kind: "registered" }, terms(read("personal", "Entry"), false)),
    tariff({ id: "source-premium", provider: "source", name: "Premium", kind: "subscription" }, terms(read("personal", "Premium"), true)),
    tariff({
      id: "source-taxi", provider: "source", name: "Taxi & Private Hire Plan", kind: "subscription",
      eligibility: { type: "membership", description: "Licensed taxi and private hire drivers" },
    }, { ...terms(taxi, true), ...(free ? { notes: `Promotion: ${free}.` } : {}) }),
  ];
}

export const source: Provider = {
  id: "source", name: "Source", url,
  load: async (fetchText) => parseSource(await fetchText(url, "en")),
};
