import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { outside, table, tariff, window } from "./irish.ts";

const url = "https://ezo.ie/for-drivers/subscriptions/";

export function parseEzo(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [hours] = find(text, /Night rates apply (\d+[ap]m[–-]\d+[ap]m)\. All prices are per kWh and include VAT\./, "EZO: night and VAT");
  find(text, /Discounted subscription rates apply to EZO-owned chargers only\. Standard rates apply when charging on other chargers/, "EZO: network of the rates");
  find(text, /available across the EZO charging network in the Republic of Ireland/, "EZO: country of the rates");
  find(text, /Overstay fees, access fees and any other applicable location-specific charges are not included/, "EZO: additional fees");
  const night = window(hours!);
  const $ = cheerio.load(html);
  const cell = table($, $("#ezo-compare table"), "EZO");

  return ["PAYG", "Everyday", "Miles", "Pro"].map((plan) => {
    const fee = cell("Monthly fee", plan);
    if ((fee === "—") !== (plan === "PAYG")) throw new Error(`EZO: unexpected monthly fee "${fee}" for ${plan}`);
    return tariff({
      id: `ezo-${plan.toLowerCase()}`, provider: "ezo", name: plan === "PAYG" ? "PAYG" : `EZO ${plan}`,
      kind: plan === "PAYG" ? "registered" : "subscription",
    }, {
      base_fee: plan === "PAYG" ? null : { amount: parseAmount(fee), per: "month" },
      energy: (["AC", "DC"] as const).flatMap((current) => {
        const day = parseAmount(cell(`${current} day`, plan)), offPeak = parseAmount(cell(`${current} night ${hours}`, plan));
        if (day === offPeak) return [{ price: day, precision: "exact" as const, current }];
        return [
          { price: day, precision: "exact" as const, current, time: outside(night) },
          { price: offPeak, precision: "exact" as const, current, time: night },
        ];
      }),
      source: { url, method: "scraped" },
      notes: (plan === "PAYG" ? "Standard rate, EZO says that costs can vary by location. " : "Only at chargers owned by EZO. ")
        + "Connection, access and overstay fees may be added depending on the location, the amounts are not stated.",
    });
  });
}

export const ezo: Provider = {
  id: "ezo", name: "EZO", url,
  load: async (fetchText) => parseEzo(await fetchText(url, "en")),
};
