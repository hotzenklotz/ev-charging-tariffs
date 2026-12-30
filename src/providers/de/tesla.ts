import { z } from "zod";
import driverJson from "./manual/tesla.json" with { type: "json" };
import { ParsedTariff } from "../../schema.ts";
import { adacUrl, parseAdac } from "./sources/adac.ts";
import { parseAmount, type Provider } from "../../util.ts";

export function parseTesla(adacHtml: string, today: string): ParsedTariff {
  const m = parseAdac(adacHtml, today).text.match(/Supercharging-Mitgliedschaft für (\d+,\d+ Euro) im Monat/);
  if (!m) throw new Error("Tesla: membership fee not found at ADAC");
  return {
    id: "tesla-membership", provider: "tesla", name: "Supercharging membership", kind: "subscription",
    eligibility: { type: "vehicle", description: "Vehicles of other brands" },
    versions: [{
      valid_from: null,
      base_fee: { amount: parseAmount(m[1]!), per: "month" },
      energy: [],
      blocking_fee: { status: "unknown" },
      source: { url: adacUrl, method: "third_party" },
      notes: "At locations open to other brands, the price for Tesla vehicles applies (tesla-driver).",
    }],
  };
}

/**
 * The website rejects automated requests (403). Energy prices differ per location and time of day and are not
 * published anywhere in full, so manual/tesla.json only holds one example location from a press report.
 */
export const tesla: Provider = {
  id: "tesla", name: "Tesla Supercharger", url: "https://www.tesla.com/de_de/supercharger",
  load: async (fetchText, today) =>
    [...z.array(ParsedTariff).parse(driverJson), parseTesla(await fetchText(adacUrl), today)],
};
