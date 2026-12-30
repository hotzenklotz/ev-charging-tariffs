import type { ParsedTariff } from "../../schema.ts";
import { AC, pageText, parseAmount } from "../../util.ts";
import { find, simple, tariff } from "./common.ts";

/** Supermarkets */

const DC = { current: "DC" } as const;
const exact = (price: string, rule: object) => ({ price: parseAmount(price), precision: "exact" as const, ...rule });
const unknown = { status: "unknown" as const };

const datsUrl = "https://dats24.be/nl/particulier/laden/laadpas";

export function parseDats24(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [fee] = find(text, /Je betaalt een abonnementskost van (€ [\d,]+) per maand\./, "DATS 24: base fee");
  const prices = (kind: string) => find(text, new RegExp(
    String.raw`Tarieven voor ${kind} Met je DATS 24-laadpas: (€ [\d,]+ per kWh) \(incl\. BTW\) Met je bankkaart: (€ [\d,]+ per kWh) \(incl\. BTW\)`,
  ), `DATS 24: price for ${kind}`);
  const [ac, dc] = [prices(String.raw`normaal laden \(AC\)`), prices(String.raw`snelladen \(DC\)`)];
  find(text, /(Geen verborgen kosten zoals opstartkosten per laadbeurt, rotatietarief en transactiekosten)/, "DATS 24: statement on other fees");
  return [
    tariff({ id: "dats24-card", provider: "dats24", name: "DATS 24-laadpas", kind: "subscription" }, datsUrl, {
      base_fee: { amount: parseAmount(fee!), per: "month" }, energy: [exact(ac[0]!, AC), exact(dc[0]!, DC)], blocking_fee: { status: "none" },
    }),
    tariff({ id: "dats24-adhoc", provider: "dats24", name: "Bankkaart", kind: "adhoc" }, datsUrl, {
      base_fee: null, energy: [exact(ac[1]!, AC), exact(dc[1]!, DC)], blocking_fee: unknown,
    }),
  ];
}

const lidlUrl = "https://www.lidl.be/c/nl-BE/e-mobility/s10018194";

export function parseLidl(html: string): ParsedTariff[] {
  const text = pageText(html);
  const energy = (name: string) => {
    const [ac, dc] = find(text, new RegExp(String.raw`Tarief ${name} ?: AC: ([\d,]+ ?€/kWh) & DC: ([\d,]+ ?€/kWh)`), `Lidl: price of ${name}`);
    return [exact(ac!, AC), exact(dc!, DC)];
  };
  return [
    tariff({ id: "lidl-plus", provider: "lidl", name: "Lidl Plus", kind: "registered" }, lidlUrl, {
      base_fee: null, energy: energy("Lidl Plus"), blocking_fee: unknown, notes: "Temporary coupons are not included.",
    }),
    tariff({ id: "lidl-adhoc", provider: "lidl", name: "Lidl.be", kind: "adhoc" }, lidlUrl, {
      base_fee: null, energy: energy(String.raw`Lidl\.be`), blocking_fee: unknown,
    }),
  ];
}

const aldiUrl = "https://www.aldi.be/supermarkten.html";

export function parseAldi(html: string): ParsedTariff[] {
  const [ac, dcFrom, dcTo, dc] = find(pageText(html),
    /Huidige tarieven: 11 tot 22 ?kW: (€ [\d.,]+) incl\. BTW (\d+) tot (\d+) ?kW: (€ [\d.,]+) incl\. BTW Opgelet/, "ALDI: prices");
  return [tariff({ id: "aldi-nord-adhoc", provider: "aldi-nord", name: "Laadpas", kind: "adhoc" }, aldiUrl, {
    base_fee: null,
    energy: [exact(ac!, AC), exact(dc!, { current: "DC", power_kw: { at_least: Number(dcFrom), up_to: Number(dcTo) } })],
    blocking_fee: unknown,
    notes: "Charging starts with a charge card of any provider, who may add costs of their own.",
  })];
}

export const dats24 = simple("dats24", "DATS 24 (Colruyt Group)", datsUrl, parseDats24);
export const lidl = simple("lidl", "Lidl", lidlUrl, parseLidl);
export const aldi = simple("aldi-nord", "ALDI", aldiUrl, parseAldi);
