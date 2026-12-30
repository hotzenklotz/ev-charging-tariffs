import type { ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount } from "../../util.ts";
import { exact, find, provider, tariff } from "./common.ts";

const url = "https://www.renault.fr/solutions-de-recharge/plug-inn-fast-charge.html";
const passUrl = "https://www.renault.fr/solutions-de-recharge/charge-pass.html";

/** Fast charging network of Renault, formerly Mobilize Fast Charge */
export function parsePlugInn(html: string, passHtml: string): ParsedTariff[] {
  const text = pageText(html).replace(/[⁽⁾⁰¹²³⁴-⁹]+/g, "");
  const [intense, basic, card, offer] = find(text,
    /(\S+€ \/ kWh) via charge pass - INTENSE abonnement sans engagement (\S+€ \/ kWh) via charge pass - BASIC sans abonnement (\S+€ \/ kWh) (?:(\S+€ \/ kWh en semaine sur certaines stations) ?\S? ?)?via carte bancaire/,
    "Plug Inn: prices");
  const [hours, fee] = find(text, /des frais s'appliquent au-delà d’(\d+) heure de stationnement : (\d+,\d+€)\/min/, "Plug Inn: idle fee");
  const [base] = find(pageText(passHtml), /formule INTENSE (\d+\.\d+€)\/mois sans engagement/, "Plug Inn: base fee");

  const DC = { current: "DC" } as const;
  const blocking_fee = {
    status: "applies" as const, rules: [{ per_minute: parseAmount(fee!), after_minutes: Number(hours) * 60, max: null }],
  };
  const [duration] = find(text, /Pour les nouveaux clients, le tarif est valable pendant (\d+ an)/, "Plug Inn: duration for new customers");
  const notes = `New customers get this price for ${parseInt(duration!)} year from the activation of the pass.`;
  const eligibility = { type: "vehicle" as const, description: "Renault, Dacia and Alpine" };
  return [
    tariff({ id: "plug-inn-adhoc", provider: "plug-inn", name: "Carte bancaire", kind: "adhoc" }, url, {
      base_fee: null, energy: [exact(card!, DC)], blocking_fee,
      ...(offer ? { notes: "Cheaper on weekdays at some stations as a temporary offer." } : {}),
    }),
    tariff({ id: "plug-inn-basic", provider: "plug-inn", name: "Charge pass Basic", kind: "registered", eligibility }, url,
      { base_fee: null, energy: [exact(basic!, DC)], blocking_fee, notes }),
    tariff({ id: "plug-inn-intense", provider: "plug-inn", name: "Charge pass Intense", kind: "subscription", eligibility }, passUrl,
      { base_fee: { amount: parseAmount(base!), per: "month" }, energy: [exact(intense!, DC)], blocking_fee, notes }),
  ];
}

export const plugInn = provider("plug-inn", "Plug Inn fast charge (Renault)", [url, passUrl], parsePlugInn);
