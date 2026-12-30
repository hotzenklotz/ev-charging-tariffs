import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { cents, find, pageText, parseAmount, parsePrice, type Provider } from "../../util.ts";
import { tariff, window } from "./british.ts";

const url = "https://www.gridserve.com/pricing-2/";
const termsUrl = "https://www.gridserve.com/legal-area/charging-membership-terms-and-conditions/";

export function parseGridserve(html: string, termsHtml: string): ParsedTariff[] {
  const text = pageText(html);
  const range = String.raw`(\d+p/kWh) to (\d+p/kWh)`;
  const app = find(text, new RegExp(
    String.raw`DC Charging with the app is ${range} at all locations\* and (\d+p/kWh) when charging between (\d\d:\d\d-\d\d:\d\d)\.`), "Gridserve: app price");
  const contactless = find(text, new RegExp(
    String.raw`Pricing for DC Charging with contactless payment is based on your location, with the price ranging from ${range}\.`), "Gridserve: contactless price");
  const [ac] = find(text, /The price for standalone AC Charging is (\d+p\/kWh)\./, "Gridserve: AC price");
  const [fee, discount] = find(text, /GRIDSERVE Plus Members Only (£\d+\.\d+) p\/m for (\d+)% off Cancel anytime/, "Gridserve: Plus");
  const [from, to, offPeak, plusOffPeak] = find(text,
    /Charge between (\d\d:\d\d) and (\d\d:\d\d) using the GRIDSERVE app and pay (\d+p\/kWh)\. If you’re a GRIDSERVE Plus member, you’ll pay just (\d+p\/kWh)\./,
    "Gridserve: off-peak price");
  const night = window(app[3]!);
  if (`${from}-${to}` !== app[3] || offPeak !== app[2]) throw new Error("Gridserve: contradictory off-peak prices");

  const [termsDiscount, limit] = find(pageText(termsHtml),
    /Membership gives you (\d+)% discount off the standard contactless price .*? The \d+% discount only applies for the first (\d+) ?kWh per month\./,
    "Gridserve: membership terms");
  if (termsDiscount !== discount) throw new Error("Gridserve: contradictory discounts");

  const day = parsePrice(contactless.join(" - "), "GBP");
  if (day.price_max === undefined) throw new Error("Gridserve: contactless price is not a range");
  const member = (price: number) => cents(price * (1 - Number(discount) / 100));
  const acRule: EnergyPrice = { price: parseAmount(ac!, "GBP"), precision: "exact", current: "AC" };
  const nightRule = (price: string): EnergyPrice => ({ price: parseAmount(price, "GBP"), precision: "exact", current: "DC", time: night });
  const source = { url, method: "scraped" } as const;
  const notes = "AC sockets on DC charging units cost as much as DC.";
  return [
    tariff({ id: "gridserve-adhoc", provider: "gridserve", name: "Contactless", kind: "adhoc" }, {
      energy: [{ ...day, current: "DC" }, acRule], source, notes,
    }),
    tariff({ id: "gridserve-app", provider: "gridserve", name: "GRIDSERVE app", kind: "registered" }, {
      energy: [{ ...parsePrice(`${app[0]} - ${app[1]}`, "GBP"), current: "DC" }, nightRule(offPeak!), acRule], source, notes,
    }),
    tariff({ id: "gridserve-plus", provider: "gridserve", name: "GRIDSERVE Plus", kind: "subscription" }, {
      base_fee: { amount: parseAmount(fee!, "GBP"), per: "month" },
      energy: [
        { price: member(day.price), price_max: member(day.price_max), precision: "range", current: "DC" },
        nightRule(plusOffPeak!),
      ],
      source,
      notes: `${discount}% off the contactless price, rounded, for the first ${limit} kWh per month. The price for AC is not stated separately.`,
    }),
  ];
}

export const gridserve: Provider = {
  id: "gridserve", name: "Gridserve", url,
  load: async (fetchText) => parseGridserve(await fetchText(url, "en"), await fetchText(termsUrl, "en")),
};
