import type { ParsedTariff } from "../../schema.ts";
import { AC, DC_FROM_150, find, pageText, parseAmount, type Provider } from "../../util.ts";
import { tariff } from "./british.ts";

const lidlUrl = "https://www.lidl.co.uk/c/electric-vehicle-charging/s10049808";
const smartChargeUrl = "https://smartcharge.co.uk/";
const arnoldClarkUrl = "https://www.arnoldclark.com/charge";
const arnoldClarkPlanUrl = "https://www.arnoldclark.com/charge/subscription";

const exact = (amount: string) => ({ price: parseAmount(amount, "GBP"), precision: "exact" as const });
const scraped = (url: string) => ({ url, method: "scraped" as const });

export function parseLidl(html: string): ParsedTariff[] {
  const m = find(pageText(html), new RegExp(
    String.raw`Fast Charger Tariff: (£\d+\.\d+/kWh) with the Lidl Plus app\. (£\d+\.\d+/kWh) through the third-party website\. .{0,90}?` +
    String.raw`Rapid Charger Tariff: (£\d+\.\d+/kWh) with the Lidl Plus app\. (£\d+\.\d+/kWh) through the third-party website or via contactless payment`), "Lidl: prices");
  const terms = (ac: string, dc: string) =>
    ({ energy: [{ ...exact(ac), current: "AC" as const }, { ...exact(dc), current: "DC" as const }], source: scraped(lidlUrl) });
  return [
    tariff({ id: "lidl-plus", provider: "lidl", name: "Lidl Plus", kind: "registered" }, terms(m[0]!, m[2]!)),
    tariff({ id: "lidl-adhoc", provider: "lidl", name: "Website / contactless", kind: "adhoc" }, terms(m[1]!, m[3]!)),
  ];
}

export function parseSmartCharge(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [dc, ac] = find(text,
    /Our ultra-rapid charging service is maximum (\d+p per kWh)\. We also have some slower charging locations which provide up to 7kW or 22kW at a maximum rate of (\d+p per kWh)\./,
    "Smart Charge: prices");
  const [minutes, perMinute, max] = find(text,
    /remains plugged in for more than (\d+) minutes and your charging session has finished\. .{0,160}? An Idle fee of (£\d+\.\d+) per minute, capped at (£\d+) applies\. No fee will apply while your EV is still charging\./,
    "Smart Charge: idle fee");
  find(text, /Idle fee only applicable to our 150kW\+ charge/, "Smart Charge: power of the idle fee");
  return [tariff({ id: "smart-charge-adhoc", provider: "smart-charge", name: "Contactless", kind: "adhoc" }, {
    energy: [{ ...exact(dc!), ...DC_FROM_150 }, { ...exact(ac!), ...AC }],
    blocking_fee: {
      status: "applies",
      rules: [{ ...DC_FROM_150, per_minute: parseAmount(perMinute!, "GBP"), after_minutes: Number(minutes), max: parseAmount(max!, "GBP") }],
    },
    source: scraped(smartChargeUrl),
    notes: "Maximum prices, some locations may be cheaper. Nectar members pay less at participating locations, the amount is not stated. "
      + "The blocking fee only applies once charging has finished, after a grace period of 5 minutes.",
  })];
}

export function parseArnoldClark(html: string, planHtml: string): ParsedTariff[] {
  // The page writes "£0.55p/kWh".
  const [price] = find(pageText(html), /Public ultra-rapid charging\. Open to everyone\. Current rate (£0\.\d\d)p\/kWh/, "Arnold Clark: price");
  const [member, fee, standard] = find(pageText(planHtml),
    /discounted charge rate of just (\d+p\/kWh) .*? It's only (£\d+\.\d+)\/month! .*? versus our standard tariff of (\d+p\/kWh)/, "Arnold Clark: subscription");
  if (parseAmount(standard!, "GBP") !== parseAmount(price!, "GBP")) throw new Error("Arnold Clark: contradictory standard prices");
  return [
    tariff({ id: "arnold-clark-adhoc", provider: "arnold-clark", name: "Pay & Go", kind: "adhoc" }, {
      energy: [{ ...exact(price!), current: "DC" }], source: scraped(arnoldClarkUrl),
    }),
    tariff({ id: "arnold-clark-subscription", provider: "arnold-clark", name: "Arnold Clark Charge subscription", kind: "subscription" }, {
      base_fee: { amount: parseAmount(fee!, "GBP"), per: "month" },
      energy: [{ ...exact(member!), current: "DC" }], source: scraped(arnoldClarkPlanUrl),
      notes: "Booked and used through the Octopus Electroverse app or card.",
    }),
  ];
}

export const lidl: Provider = {
  id: "lidl", name: "Lidl", url: lidlUrl,
  load: async (fetchText) => parseLidl(await fetchText(lidlUrl, "en")),
};
export const smartCharge: Provider = {
  id: "smart-charge", name: "Smart Charge (Sainsbury's)", url: smartChargeUrl,
  load: async (fetchText) => parseSmartCharge(await fetchText(smartChargeUrl, "en")),
};
export const arnoldClark: Provider = {
  id: "arnold-clark", name: "Arnold Clark Charge", url: arnoldClarkUrl,
  load: async (fetchText) => parseArnoldClark(await fetchText(arnoldClarkUrl, "en"), await fetchText(arnoldClarkPlanUrl, "en")),
};
