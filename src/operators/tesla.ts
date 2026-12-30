import { z } from "zod";
import teslaJson from "./manual/tesla.json" with { type: "json" };
import { manualProvider } from "../manual.ts";
import type { ParsedTariff } from "../schema.ts";
import type { Provider } from "../util.ts";

export type TeslaManualCountry = keyof typeof teslaJson;

const Entry = z.strictObject({
  locale: z.string(),
  driver: z.tuple([z.number().positive(), z.number().positive()]),
  non_tesla: z.tuple([z.number().positive(), z.number().positive()]),
  membership_fee: z.number().positive(),
});
const entries = z.record(z.string(), Entry).parse(teslaJson);

const NOTE = "Manual entry (checked 2026-12-30). tesla.com rejects automated requests (403) and Supercharger prices vary dynamically by station and time of day. The Tesla app is authoritative.";

/**
 * Hand-maintained Tesla Supercharger price ranges and membership fee for European countries where
 * no automated public register or third-party feed is available.
 */
export const tesla = (country: TeslaManualCountry): Provider => {
  const { locale, driver, non_tesla, membership_fee } = entries[country]!;
  const url = `https://www.tesla.com/${locale}/supercharger`;
  const source = { url, method: "manual" as const };
  const tariffs: ParsedTariff[] = [
    {
      id: "tesla-driver",
      provider: "tesla",
      name: "Supercharger for Tesla vehicles",
      kind: "registered",
      eligibility: { type: "vehicle", description: "Tesla vehicles" },
      versions: [{
        valid_from: null,
        base_fee: null,
        energy: [{ price: driver[0], price_max: driver[1], precision: "range", current: "DC" }],
        blocking_fee: { status: "unknown" },
        source,
        notes: `Typical range across locations and peak/off-peak windows. ${NOTE}`,
      }],
    },
    {
      id: "tesla-adhoc",
      provider: "tesla",
      name: "Supercharger for other brands",
      kind: "registered",
      eligibility: { type: "vehicle", description: "Vehicles of other brands at open Superchargers" },
      versions: [{
        valid_from: null,
        base_fee: null,
        energy: [{ price: non_tesla[0], price_max: non_tesla[1], precision: "range", current: "DC" }],
        blocking_fee: { status: "unknown" },
        source,
        notes: `Typical non-member range at locations open to other brands. ${NOTE}`,
      }],
    },
    {
      id: "tesla-membership",
      provider: "tesla",
      name: "Supercharging membership",
      kind: "subscription",
      eligibility: { type: "vehicle", description: "Vehicles of other brands" },
      versions: [{
        valid_from: null,
        base_fee: { amount: membership_fee, per: "month" },
        energy: [{ price: driver[0], price_max: driver[1], precision: "range", current: "DC" }],
        blocking_fee: { status: "unknown" },
        source,
        notes: `Unlocks Tesla vehicle rates at locations open to other brands. ${NOTE}`,
      }],
    },
  ];
  return manualProvider("tesla", "Tesla Supercharger", url, tariffs);
};
