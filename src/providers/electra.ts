import { z } from "zod";
import type { EnergyPrice, ParsedTariff } from "../schema.ts";
import { parseAmount, type Provider } from "../util.ts";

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

function germany<T>(data: { result: { pageContext: { components: { countryItems?: { countryCode: string; items: T[] }[] | undefined }[] } } }): T[] {
  const found = data.result.pageContext.components.flatMap((c) => c.countryItems ?? []).filter((c) => c.countryCode === "DE");
  if (found.length !== 1) throw new Error("Electra: prices for Germany not found unambiguously");
  return found[0]!.items;
}

export function parseElectra(priceJson: string, plusJson: string): ParsedTariff[] {
  const prices = germany(page(PriceItem).parse(JSON.parse(priceJson)));
  const plans = germany(page(PlanItem).parse(JSON.parse(plusJson)));

  const standard = (helmet: string) => {
    const item = prices.filter((i) => i.helmet === helmet && i.subPrice.includes("kWh inkl. MwSt"));
    if (item.length !== 1) throw new Error(`Electra: price "${helmet}" not found unambiguously`);
    return item[0]!;
  };
  // Subscription prices are published as a discount on the app price, so this must be a single amount.
  const appItem = standard("Mit App"), adhoc = standard("Ohne App");
  const adhocPrefix = adhoc.pricePrefix?.trim() ?? "";
  if (appItem.pricePrefix?.trim() || !["", "Ab"].includes(adhocPrefix)) throw new Error("Electra: unexpected price prefix");
  const app = parseAmount(appItem.price);

  const tariff = (
    id: string, name: string, kind: ParsedTariff["kind"], price: number,
    precision: EnergyPrice["precision"] = "exact", base_fee: ParsedTariff["versions"][number]["base_fee"] = null,
  ): ParsedTariff => ({
    id, provider: "electra", name, kind,
    versions: [{
      valid_from: null, base_fee,
      energy: [{ price, precision, current: "DC" }],
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
    }],
  });

  const subscriptions = ["Essential", "Smart"].flatMap((name) => {
    const item = plans.find((p) => p.helmet === `Electra+ ${name}`);
    const monthly = item?.monthly[0], yearly = item?.yearly[0];
    const month = monthly?.priceDetailTitle?.match(/^(\d+\.\d+€) \/ Monat$/);
    const year = JSON.stringify(yearly?.priceDetailSubtitle ?? null).match(/(\d+\.\d+€) \/ Jahr/);
    if (!monthly || !yearly || !month || !year) throw new Error(`Electra: plan "${name}" not readable`);
    const discounted = (p: z.infer<typeof Plan>) => {
      if (p.pricePrefix?.trim() !== "Sparen Sie") throw new Error(`Electra: plan "${name}" no longer states a discount`);
      return Math.round((app - parseAmount(p.price)) * 100) / 100;
    };
    const id = `electra-${name.toLowerCase()}`;
    return [
      tariff(`${id}-monthly`, `Electra+ ${name} (monthly)`, "subscription", discounted(monthly), "exact", { amount: parseAmount(month[1]!), per: "month" }),
      tariff(`${id}-annual`, `Electra+ ${name} (annual)`, "subscription", discounted(yearly), "exact", { amount: parseAmount(year[1]!), per: "year" }),
    ];
  });
  return [
    tariff("electra-adhoc", "Bank card", "adhoc", parseAmount(adhoc.price), adhocPrefix === "Ab" ? "from" : "exact"),
    tariff("electra-app", "Electra app", "registered", app),
    ...subscriptions,
  ];
}

export const electra: Provider = {
  id: "electra", name: "Electra", url,
  load: async (fetchText) => {
    const [price, plus] = await Promise.all([fetchText(dataUrl("price")), fetchText(dataUrl("electra-plus"))]);
    return parseElectra(price, plus);
  },
};
