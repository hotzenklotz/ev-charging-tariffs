import { z } from "zod";
import powerdotJson from "./manual/powerdot.json" with { type: "json" };
import { manualProvider } from "../manual.ts";
import { ParsedTariff } from "../schema.ts";
import type { Provider } from "../util.ts";

export type PowerdotCountry = keyof typeof powerdotJson;

const Entry = z.strictObject({ url: z.url(), tariffs: z.array(ParsedTariff).min(1) });
const entries = z.record(z.string(), Entry).parse(powerdotJson);

export const powerdot = (country: PowerdotCountry): Provider => {
  const entry = entries[country]!;
  return manualProvider("powerdot", "Powerdot", entry.url, entry.tariffs);
};
