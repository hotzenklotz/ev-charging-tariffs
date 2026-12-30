import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { AC, cents, DC_BELOW_150, DC_FROM_150, find, pageText, parseAmount, type Provider } from "../../util.ts";
import { tariff, window } from "./british.ts";

const url = "https://www.believ.com/drivers/pricing/";

export function parseBeliev(html: string): ParsedTariff[] {
  const text = pageText(html);
  const amounts = find(text,
    /Pay As You Go Charging prices typically Day Night \(typically midnight-6am\) Fast (\d+p) \/kWh (\d+p) \/kWh Rapid (\d+p) \/kWh Ultra Rapid (\d+p) \/kWh Pricing varies by location\./,
    "Believ: prices").map((a) => parseAmount(a, "GBP"));
  const [day, night, rapid, ultra] = amounts as [number, number, number, number];
  if (night >= day) throw new Error("Believ: night price is not below the day price");
  find(text, /We offer cheaper overnight charging in selected areas, usually between midnight and 6am\./, "Believ: night tariff");
  const [fee, offFast, offRapid] = find(text,
    /(£\d+)\/month subscription – and you can cancel at any time Cheaper charging across our network Save (\d+p)\/kWh on fast chargers Save (\d+p)\/kWh on rapid chargers/,
    "Believ: membership");
  const [acFee, acHours] = find(text,
    /Fast Charger Overstay Fee \(up to 22kW\) The overstay fee for fast chargers is (\d+p) per minute, applying 1 hour after charging stops \(only applies (\d+[ap]m–\d+[ap]m) everyday\)\./,
    "Believ: AC overstay fee");
  const [dcFee] = find(text, /the overstay fee for rapid and ultra-rapid chargers is (\d+p) per minute, starting 1 hour after charging stops \(applies everyday\)\./, "Believ: DC overstay fee");

  const acPrices = (discount = 0): EnergyPrice[] => [
    { price: cents(day - discount), precision: "exact", ...AC },
    { price: cents(night - discount), price_max: cents(day - discount), precision: "range", ...AC, time: window("midnight-6am") },
  ];
  const rule = { after_minutes: 60, after_charging: true, max: null } as const;
  const common = {
    blocking_fee: {
      status: "applies" as const,
      rules: [
        { current: "AC" as const, per_minute: parseAmount(acFee!, "GBP"), ...rule, time: window(acHours!) },
        { current: "DC" as const, per_minute: parseAmount(dcFee!, "GBP"), ...rule },
      ],
    },
    source: { url, method: "scraped" as const },
  };
  const notes = "Typical prices, they vary by location. The lower night price only applies in selected areas.";
  return [
    tariff({ id: "believ-adhoc", provider: "believ", name: "Pay As You Go", kind: "adhoc" }, {
      ...common, energy: [...acPrices(), { price: rapid, precision: "exact", ...DC_BELOW_150 }, { price: ultra, precision: "exact", ...DC_FROM_150 }], notes,
    }),
    tariff({ id: "believ-member", provider: "believ", name: "Believ membership", kind: "subscription" }, {
      ...common, base_fee: { amount: parseAmount(fee!, "GBP"), per: "month" },
      energy: [...acPrices(parseAmount(offFast!, "GBP")), { price: cents(rapid - parseAmount(offRapid!, "GBP")), precision: "exact", ...DC_BELOW_150 }],
      notes: `${notes} Calculated from the stated discounts, none is stated for ultra-rapid chargers.`,
    }),
  ];
}

export const believ: Provider = {
  id: "believ", name: "Believ", url,
  load: async (fetchText) => parseBeliev(await fetchText(url, "en")),
};
