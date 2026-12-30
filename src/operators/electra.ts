import { z } from "zod";
import { COUNTRIES, type Country } from "../country.ts";
import type { EnergyPrice, ParsedTariff } from "../schema.ts";
import { cents, parseAmount, parsePrice, type Provider } from "../util.ts";

const url = "https://www.go-electra.com/de/price/";
// The HTML does not say which price belongs to which country, the data file behind the same page does.
const dataUrl = (page: string) => `https://www.go-electra.com/page-data/de/${page}/page-data.json`;

const page = <T extends z.ZodType>(item: T) => z.object({
  result: z.object({ pageContext: z.object({ components: z.array(z.object({
    countryItems: z.array(z.object({ countryCode: z.string(), items: z.array(item) })).optional(),
  })) }) }),
});
const PriceItem = z.object({ helmet: z.string(), price: z.string(), subPrice: z.string(), pricePrefix: z.string().optional() });
const Plan = z.object({
  price: z.string(),
  pricePrefix: z.string().optional(),
  priceDetailTitle: z.string().optional(),
  priceDetailSubtitle: z.unknown(),
});
const PlanItem = z.object({ helmet: z.string(), monthly: z.array(Plan), yearly: z.array(Plan) });

function forCountry<T>(country: Country, data: { result: { pageContext: { components: { countryItems?: { countryCode: string; items: T[] }[] | undefined }[] } } }): T[] | undefined {
  const found = data.result.pageContext.components.flatMap((c) => c.countryItems ?? []).filter((c) => c.countryCode === country.toUpperCase());
  if (found.length > 1) throw new Error("Electra: several entries for the same country");
  return found[0]?.items;
}

export function parseElectra(priceJson: string, plusJson: string, country: Country): ParsedTariff[] {
  const { currency } = COUNTRIES[country];
  const prices = forCountry(country, page(PriceItem).parse(JSON.parse(priceJson)));
  if (!prices) throw new Error(`Electra: no prices for ${country}`);
  // The subscription is not offered in all countries.
  const plans = forCountry(country, page(PlanItem).parse(JSON.parse(plusJson)));

  const standard = (helmet: string) => {
    const item = prices.filter((i) => i.helmet === helmet && i.subPrice.includes("kWh inkl. MwSt"));
    if (item.length !== 1) throw new Error(`Electra: price "${helmet}" not found unambiguously`);
    return item[0]!;
  };
  const appItem = standard("Mit App"), adhoc = standard("Ohne App");
  const adhocPrefix = adhoc.pricePrefix?.trim() ?? "";
  const appPrefix = appItem.pricePrefix?.trim() ?? "";
  const byDemand = appPrefix === "Preis variiert je nach Auslastung zwischen";
  if ((appPrefix && !byDemand) || !["", "Ab"].includes(adhocPrefix)) throw new Error("Electra: unexpected price prefix");
  const app = parsePrice(appItem.price, currency);

  const tariff = (
    id: string, name: string, kind: ParsedTariff["kind"],
    price: Pick<EnergyPrice, "price" | "price_max" | "precision">, base_fee: ParsedTariff["versions"][number]["base_fee"] = null,
  ): ParsedTariff => ({
    id, provider: "electra", name, kind,
    versions: [{
      valid_from: null, base_fee,
      energy: [{ ...price, current: "DC" }],
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
      ...(byDemand && kind !== "adhoc" ? { notes: "The price varies with demand and is shown in the app." } : {}),
    }],
  });

  const subscriptions = !plans ? [] : ["Essential", "Smart"].flatMap((name) => {
    const item = plans.find((p) => p.helmet === `Electra+ ${name}`);
    const monthly = item?.monthly[0], yearly = item?.yearly[0];
    const month = monthly?.priceDetailTitle?.match(/^(\d+\.\d+ ?(?:€|[A-Z]{3})) \/ Monat$/);
    const year = JSON.stringify(yearly?.priceDetailSubtitle ?? null).match(/(\d+\.\d+ ?(?:€|[A-Z]{3})) \/ Jahr/);
    if (!monthly || !yearly || !month || !year) throw new Error(`Electra: plan "${name}" not readable`);
    const discounted = (p: z.infer<typeof Plan>) => {
      if (p.pricePrefix?.trim() !== "Sparen Sie") throw new Error(`Electra: plan "${name}" no longer states a discount`);
      const discount = parseAmount(p.price, currency);
      return {
        ...app, price: cents(app.price - discount),
        ...(app.price_max === undefined ? {} : { price_max: cents(app.price_max - discount) }),
      };
    };
    const id = `electra-${name.toLowerCase()}`;
    return [
      tariff(`${id}-monthly`, `Electra+ ${name} (monthly)`, "subscription", discounted(monthly), { amount: parseAmount(month[1]!, currency), per: "month" }),
      tariff(`${id}-annual`, `Electra+ ${name} (annual)`, "subscription", discounted(yearly), { amount: parseAmount(year[1]!, currency), per: "year" }),
    ];
  });
  return [
    tariff("electra-adhoc", "Bank card", "adhoc", { price: parseAmount(adhoc.price, currency), precision: adhocPrefix === "Ab" ? "from" : "exact" }),
    tariff("electra-app", "Electra app", "registered", app),
    ...subscriptions,
  ];
}

export const electra = (country: Country): Provider => ({
  id: "electra", name: "Electra", url,
  load: async (fetchText) => {
    const [price, plus] = await Promise.all([fetchText(dataUrl("price")), fetchText(dataUrl("electra-plus"))]);
    return parseElectra(price, plus, country);
  },
});
