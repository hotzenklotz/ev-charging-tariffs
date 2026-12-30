import type { ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount } from "../../util.ts";
import { DC, EURO, exact, find, provider, tariff } from "./common.ts";

const url = "https://www.enel.it/it-it/mobilita-elettrica/tariffe-abbonamenti";
const ewivaUrl = "https://ewiva.com/help/FAQ/";

const DAY = { from: "07:00", to: "20:00" };
const NIGHT = { from: "20:00", to: "07:00" };
const CLASSES = [
  { label: "quick AC fino a 43 kW", rule: { current: "AC", power_kw: { up_to: 43 } } },
  { label: "fast DC 43 kW-99 kW", rule: { ...DC, power_kw: { up_to: 99 } } },
  { label: "ultra fast HPC >99 kW", rule: { ...DC, power_kw: { over: 99 } } },
] as const;
const PRICES = CLASSES.map(({ label }) =>
  String.raw`Ricarica ${label} Giorno Notte 0?7:00-19:59 20:00-0?6:59 (\d,\d\d) (\d,\d\d) €/kWh €/kWh`).join(" ");

export function parseEnel(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(Prezzi di ricarica a consumo previsti sulle stazioni Enel)/, "Enel: own network");
  const energy = (amounts: string[]) => CLASSES.flatMap(({ rule }, i) => {
    const [day, night] = amounts.slice(2 * i, 2 * i + 2).map((a) => `${a} €`);
    return day === night ? [exact(day!, rule)] : [exact(day!, { ...rule, time: DAY }), exact(night!, { ...rule, time: NIGHT })];
  });
  const plan = (id: string, name: string, base_fee: ParsedTariff["versions"][number]["base_fee"], amounts: string[]) =>
    tariff({ id, provider: "enel", name, kind: base_fee ? "subscription" : "registered" }, url, {
      base_fee, energy: energy(amounts),
      blocking_fee: { status: "unknown" },
      notes: "Also valid at Ewiva stations. The page does not mention VAT, the price list (PDF) says it is included. " +
        "The PDF also states a lower night price for HPC and the amount of the idle fee.",
    });

  const basic = find(text, new RegExp(`Pay Per Use Basic Paghi solo i kWh .{0,300}?Tariffa a consumo ${PRICES}`), "Enel: Pay Per Use Basic");
  const [premium] = find(text, /Pay Per Use Premium Tariffa Basic e prenotazioni illimitate (\d+ €)\/anno/, "Enel: Pay Per Use Premium");
  const discounted = (id: string, name: string) => {
    const [fee, ...amounts] = find(text, new RegExp(
      String.raw`${name} Sconto di \d,\d\d€ su tariffa Basic e prenotazioni illimitate\.? (\d+(?:,\d\d)? €)/mese Giorno Notte .{0,250}?${PRICES}`,
    ), `Enel: ${name}`);
    return plan(id, name, { amount: parseAmount(fee!), per: "month" }, amounts);
  };
  return [
    plan("enel-basic", "Pay Per Use Basic", null, basic),
    plan("enel-premium", "Pay Per Use Premium", { amount: parseAmount(premium!), per: "year" }, basic),
    discounted("enel-plugandgo-super", "PlugAndGo Super"),
    discounted("enel-plugandgo-explorer", "PlugAndGo Explorer"),
  ];
}

export function parseEwiva(html: string): ParsedTariff[] {
  const [price] = find(pageText(html), new RegExp(
    `Ricaricare e pagare tramite uno di questi metodi direttamente presso una stazione Ewiva costerà ${EURO}/kWh IVA inclusa`,
  ), "Ewiva: card price");
  return [tariff({ id: "ewiva-adhoc", provider: "ewiva", name: "Pagamento con carta", kind: "adhoc" }, ewivaUrl, {
    base_fee: null,
    energy: [exact(price!, DC)],
    blocking_fee: { status: "unknown" },
    notes: "Only at stations with a card terminal.",
  })];
}

export const enel = provider("enel", "Enel", [url], parseEnel);
export const ewiva = provider("ewiva", "Ewiva", [ewivaUrl], parseEwiva);
