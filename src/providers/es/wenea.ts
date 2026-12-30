import type { ParsedTariff } from "../../schema.ts";
import { cents, DC_BELOW_150, DC_FROM_150, find, pageText, parseAmount } from "../../util.ts";
import { energy, provider, tariff } from "./common.ts";

const url = "https://wenea.com/carga-con-wenea/tarifas-de-carga/";
const plansUrl = "https://wenea.com/suscripciones/";

const SPEEDS = [
  { label: "AC · hasta 43kW", rule: { current: "AC", power_kw: { up_to: 43 } } },
  { label: "DC · hasta 149kW", rule: DC_BELOW_150 },
  { label: "HPC · desde 150kW", rule: DC_FROM_150 },
] as const;

export function parseWenea(html: string, plansHtml: string): ParsedTariff[] {
  const text = pageText(html), plans = pageText(plansHtml);
  find(text, /(Las estaciones propias de Wenea ofrecen tarifas uniformes)/, "Wenea: uniform prices at own stations");

  // Every price is on the page twice, for large and for small screens.
  const prices = SPEEDS.map(({ label, rule }) => {
    const found = [...text.matchAll(new RegExp(String.raw`${label} (?:(?! kWh|·).)*? (\d+,\d+) ?€/kWh Con Wenea Everyday (\d+,\d+) ?€/kWh`, "g"))]
      .map((m) => [`${m[1]} €/kWh`, `${m[2]} €/kWh`] as const);
    if (!found.length || new Set(found.map(String)).size > 1) throw new Error(`Wenea: price "${label}" not found unambiguously`);
    return { basic: energy(found[0]![0], rule), everyday: energy(found[0]![1], rule) };
  });

  const [discount, month, year] = find(plans,
    /Wenea Everyday Cargo en distintos puntos (\d+) % de descuento en el precio del kWh en los puntos adheridos\. (\S+ €)\/mes · (\S+ €)\/año/, "Wenea: Everyday");
  const [station, otherDiscount, stationMonth, stationYear] = find(plans,
    /Wenea MyStation Suelo volver a la misma estación (\S+ €\/kWh) en la estación compatible que elijas y un (\d+) % de descuento en los demás puntos adheridos\. (\S+ €)\/mes · (\S+ €)\/año/,
    "Wenea: MyStation");
  if (otherDiscount !== discount) throw new Error("Wenea: different discounts");
  for (const { basic, everyday } of prices)
    if (Math.abs(cents(basic.price * (1 - Number(discount) / 100)) - everyday.price) > 0.011) throw new Error("Wenea: Everyday price does not match the discount");

  const blocking_fee = { status: "unknown" as const };
  const plan = (id: string, name: string, amount: string, per: "month" | "year", notes: string) =>
    tariff({ id, provider: "wenea", name, kind: "subscription" }, plansUrl,
      { base_fee: { amount: parseAmount(amount), per }, energy: prices.map((p) => p.everyday), blocking_fee, notes });
  const everydayNotes = "Only at participating stations, according to Wenea its own network.";
  const stationNotes = `${everydayNotes} At one compatible station of your choice the price is ${parseAmount(station!)} €/kWh.`;
  return [
    tariff({ id: "wenea-adhoc", provider: "wenea", name: "Sin suscripción", kind: "adhoc" }, url, {
      base_fee: null, energy: prices.map((p) => p.basic), blocking_fee,
      notes: "Stations run together with other companies may have different prices. The page does not mention VAT.",
    }),
    plan("wenea-everyday-monthly", "Wenea Everyday", month!, "month", everydayNotes),
    plan("wenea-everyday-annual", "Wenea Everyday (anual)", year!, "year", everydayNotes),
    plan("wenea-mystation-monthly", "Wenea MyStation", stationMonth!, "month", stationNotes),
    plan("wenea-mystation-annual", "Wenea MyStation (anual)", stationYear!, "year", stationNotes),
  ];
}

export const wenea = provider("wenea", "Wenea", [url, plansUrl], parseWenea);
