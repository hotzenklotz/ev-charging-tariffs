import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount, parsePrice } from "../../util.ts";
import { find, provider, tariff } from "./common.ts";

const url = "https://www.engie-vianeo.com/tarifs-recharge-voiture-electrique/";
const maxUrl = "https://www.engie-vianeo.com/abonnement-recharge-voiture-electrique/";

export function parseEngieVianeo(html: string, maxHtml: string): ParsedTariff[] {
  // The page also contains the prices for Belgium.
  const france = cheerio.load(html)(".content-france");
  if (france.length !== 1) throw new Error("ENGIE Vianeo: prices for France not found unambiguously");
  const text = pageText(france.html()!);
  const [max] = find(text, /Avec abonnement Uniquement : (\S+ €) \/ kWh Partout en France/, "ENGIE Vianeo: subscription price");
  const [app] = find(text, /Sans abonnement (À partir de : \S+ € \/ kWh) Sur autoroutes/, "ENGIE Vianeo: app price");
  const [card] = find(text, /Carte bancaire (À partir de : \S+ € \/ kWh) Sur autoroutes/, "ENGIE Vianeo: card price");
  const [maxPrice, maxFee] = find(pageText(maxHtml),
    /France Belgique (\S+ €) \/ kWh Sur toutes les bornes ENGIE Vianeo en France (\S+ €) \/ mois/, "ENGIE Vianeo: subscription");
  if (max !== maxPrice) throw new Error(`ENGIE Vianeo: contradictory subscription prices ${max} and ${maxPrice}`);

  const from = (price: string) => [parsePrice(price.replace(" :", ""))];
  const blocking_fee = { status: "unknown" as const };
  const perMinute = "Some stations also charge per minute.";
  const motorway = `The page states this price for motorways. ${perMinute}`;
  const meta = (id: string, name: string, kind: ParsedTariff["kind"]) => ({ id: `engie-vianeo-${id}`, provider: "engie-vianeo", name, kind });
  return [
    tariff(meta("adhoc", "Carte bancaire", "adhoc"), url, { base_fee: null, energy: from(card!), blocking_fee, notes: motorway }),
    tariff(meta("app", "Application ENGIE Vianeo", "registered"), url, { base_fee: null, energy: from(app!), blocking_fee, notes: motorway }),
    tariff(meta("max", "ENGIE Vianeo Max", "subscription"), maxUrl, {
      base_fee: { amount: parseAmount(maxFee!), per: "month" },
      energy: [{ price: parseAmount(maxPrice!), precision: "exact" }], blocking_fee, notes: perMinute,
    }),
  ];
}

export const engieVianeo = provider("engie-vianeo", "ENGIE Vianeo", [url, maxUrl], parseEngieVianeo);
