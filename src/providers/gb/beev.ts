import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, parsePrice, type Provider } from "../../util.ts";
import { tariff, window } from "./british.ts";

const url = "https://be-ev.co.uk/charging/pricing/";

const SPEEDS = [
  { label: String.raw`Ultra-rapid chargers \(75kW\+\)`, rule: { current: "DC", power_kw: { at_least: 75 } } },
  { label: String.raw`Rapid chargers \(26 - 74kW\)`, rule: { current: "DC", power_kw: { over: 25, below: 75 } } },
  { label: String.raw`Fast chargers \(0 - 25kW\)`, rule: { current: "AC", power_kw: { up_to: 25 } } },
] as const;

export function parseBeev(html: string): ParsedTariff[] {
  const text = pageText(html);
  const speeds = SPEEDS.map(({ label, rule }) => {
    const [hours, offPeak, anytime] = find(text, new RegExp(
      String.raw`${label} Be\.EV Members \(Be\.EV app & Be\.EV RFID card\) Off-Peak \((\d+[ap]m–\d+[ap]m)\): (\d+p/kWh) ` +
      String.raw`Standard Pricing Anytime: (\d+p/kWh(?: - \d+p/kWh)?) (?:Rapid chargers|Fast chargers|What is)`), `Be.EV: prices of ${label}`);
    const standard: EnergyPrice = { ...parsePrice(anytime!, "GBP"), ...rule };
    return { standard, offPeak: { price: parseAmount(offPeak!, "GBP"), precision: "exact", ...rule, time: window(hours!) } satisfies EnergyPrice };
  });
  const [fee, flexi] = find(text, /Flexi – (£\d+\.\d+)\/month Unlocks (\d+p\/kWh) charging all day, every day across the Be\.EV network\./, "Be.EV: Flexi");
  const source = { url, method: "scraped" } as const;
  return [
    tariff({ id: "beev-member", provider: "beev", name: "Be.EV Member", kind: "registered" }, {
      energy: speeds.flatMap((s) => [s.standard, s.offPeak]), source,
      notes: "Members pay the standard price outside the off-peak hours. It depends on the location.",
    }),
    tariff({ id: "beev-flexi", provider: "beev", name: "Flexi Charging Pass", kind: "subscription" }, {
      base_fee: { amount: parseAmount(fee!, "GBP"), per: "month" },
      energy: [{ price: parseAmount(flexi!, "GBP"), precision: "exact" }], source,
      notes: "A small number of locations are excluded. The passes Go and Go Further include an amount of energy and are not part of the data.",
    }),
    tariff({ id: "beev-adhoc", provider: "beev", name: "Standard Pricing", kind: "adhoc" }, { energy: speeds.map((s) => s.standard), source }),
  ];
}

export const beev: Provider = {
  id: "beev", name: "Be.EV", url,
  load: async (fetchText) => parseBeev(await fetchText(url, "en")),
};
