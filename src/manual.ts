import { z } from "zod";
import { ParsedTariff } from "./schema.ts";
import type { Provider } from "./util.ts";

/** Builds a static provider backed by a hand-maintained JSON file, validated against the tariff schema. */
export function manualProvider(id: string, name: string, url: string, json: unknown): Provider {
  const tariffs = z.array(ParsedTariff).parse(json);
  return { id, name, url, load: async () => tariffs };
}
