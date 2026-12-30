import { z } from "zod";
import type { ParsedTariff } from "../../schema.ts";
import { addDays, find, NeedsReview, pageText } from "../../util.ts";
import { eur, provider, tariff, type Energy } from "./common.ts";

const url = "https://finescharging.com/public-api";
// Public API for third parties, documented on the page above. It has the price range of every location.
const dataUrl = "https://public.finescharging.com/v1/locations.geojson";
const termsUrl = "https://finescharging.com/tos";

const Locations = z.object({
  schema_version: z.literal(1),
  generated_at: z.string(),
  features: z.array(z.object({ properties: z.object({
    restricted: z.boolean(),
    connectors: z.record(z.string(), z.number()),
    price_range: z.object({ min: z.number().positive(), max: z.number().positive(), currency: z.literal("EUR"), unit: z.literal("kWh") }).nullable(),
  }) })),
});

const currentOf = (plug: string) => /^(CCS|CHAdeMO)/.test(plug) ? "DC" : /^Type [23] /.test(plug) ? "AC" : undefined;

export function parseFines(json: string, termsHtml: string, today: string): ParsedTariff[] {
  const data = Locations.parse(JSON.parse(json));
  if (today > addDays(data.generated_at.slice(0, 10), 14)) throw new NeedsReview(`Fines: location data has not been updated since ${data.generated_at}`);

  const open = data.features.map((f) => f.properties).filter((p) => !p.restricted);
  const prices: Record<"AC" | "DC", number[]> = { AC: [], DC: [] };
  let used = 0;
  for (const { connectors, price_range: range } of open) {
    const currents = [...new Set(Object.keys(connectors).map(currentOf))];
    // With AC and DC at different prices, the data does not say which price belongs to which.
    if (!range || !currents.length || (currents.length > 1 && range.min !== range.max)) continue;
    if (currents.includes(undefined)) continue;
    used++;
    for (const c of currents) prices[c!].push(range.min, range.max);
  }
  if (used < open.length * 0.8) throw new Error(`Fines: only ${used} of ${open.length} locations have a clear price`);

  const energy = (["AC", "DC"] as const).map((current): Energy => {
    const [price, price_max] = [Math.min(...prices[current]), Math.max(...prices[current])];
    return price === price_max ? { price, precision: "exact", current } : { price, price_max, precision: "range", current };
  });
  const usual = (["AC", "DC"] as const).map((current) => {
    const count = Map.groupBy(prices[current], (p) => p);
    return `${current} ${[...count].sort((a, b) => b[1].length - a[1].length)[0]![0]}`;
  });

  const terms = pageText(termsHtml);
  find(terms, /(Конкретните единични цени са посочени в евро с включен данък добавена стойност)/, "Fines: VAT");
  const [after] = find(terms, /начислява отделно след изтичане на (\d+) \([^)]+\) минути от края на зарядната сесия/, "Fines: grace period");
  const [per_minute] = find(terms, /Таксата Престой е в размер на (\d+,\d+) евро \(с ДДС\) за минута/, "Fines: idle fee");
  find(terms, /(обозначено за кои локации\/зарядни станции е въведена такса престой)/, "Fines: stations with an idle fee");
  return [tariff({ id: "fines-adhoc", provider: "fines", name: "Fines Charging", kind: "adhoc" }, url, {
    energy,
    blocking_fee: { status: "possible", rules: [{ per_minute: eur(per_minute!), after_minutes: Number(after), after_charging: true, max: null }] },
    notes: `Every location has its own price. Most common: ${usual.join(", ")} EUR/kWh. ` +
      "Locations with restricted access and those with AC and DC at different prices are not part of the range.",
  })];
}

export const fines = {
  ...provider("fines", "Fines Charging", [dataUrl, termsUrl], ([json, terms], today) => parseFines(json!, terms!, today)), url,
};
