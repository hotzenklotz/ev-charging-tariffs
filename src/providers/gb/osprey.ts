import type { ParsedTariff } from "../../schema.ts";
import { DC_BELOW_150, DC_FROM_150, find, pageText, parseAmount, type Provider } from "../../util.ts";
import { assertFullDay, tariff, window } from "./british.ts";

const url = "https://www.ospreycharging.co.uk/pricing-and-payment";

export function parseOsprey(html: string): ParsedTariff[] {
  const text = pageText(html);
  const m = find(text, new RegExp(
    String.raw`Pricing Ultra-Rapid (\d+p/kWh) On contactless Rapid (\d+p/kWh) On contactless ` +
    String.raw`Osprey App or Go (\d+p/kWh) Every day (\d+[ap]m-\d+[ap]m) ` +
    String.raw`Overnight Saver Rate (\d+p/kWh) Every night (\d+[ap]m-\d+[ap]m)\. Only in Osprey App or Go\.`), "Osprey: prices");
  find(text, /Prices include VAT No overstay fees or idle fees/, "Osprey: statement on VAT and idle fees");
  const [day, night] = [window(m[3]!), window(m[5]!)];
  assertFullDay([day, night], "Osprey");
  const price = (amount: string) => ({ price: parseAmount(amount, "GBP"), precision: "exact" as const });
  const common = {
    blocking_fee: { status: "none" }, source: { url, method: "scraped" },
    notes: "A small number of locations have their own prices.",
  } as const;
  return [
    tariff({ id: "osprey-app", provider: "osprey", name: "Osprey App / Osprey Go", kind: "registered" }, {
      ...common, energy: [{ ...price(m[2]!), current: "DC", time: day }, { ...price(m[4]!), current: "DC", time: night }],
    }),
    // Ultra-rapid means 150 kW or more according to www.ospreycharging.co.uk/our-rapid-ev-chargers.
    tariff({ id: "osprey-adhoc", provider: "osprey", name: "Contactless", kind: "adhoc" }, {
      ...common, energy: [{ ...price(m[0]!), ...DC_FROM_150 }, { ...price(m[1]!), ...DC_BELOW_150 }],
    }),
  ];
}

export const osprey: Provider = {
  id: "osprey", name: "Osprey Charging", url,
  load: async (fetchText) => parseOsprey(await fetchText(url, "en")),
};
