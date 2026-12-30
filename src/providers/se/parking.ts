import type { ParsedTariff } from "../../schema.ts";
import { AC, find } from "../../util.ts";
import { consumerText, KWH, price, simple, tariff } from "./common.ts";

/** Municipal parking companies, charging is paid in addition to parking */

const goteborgUrl = "https://www.parkeringgoteborg.se/elladdning/ladda-pa-besoksparkering/";

export function parseGoteborg(html: string): ParsedTariff[] {
  const [amount] = find(consumerText(html), new RegExp(
    String.raw`Priset är ${KWH} och visas i appen innan du startar laddningen\. På våra besöksparkeringar erbjuds normalladdning , upp till 22 kW`),
  "Parkering Göteborg: price");
  return [tariff("parkering-goteborg", "adhoc", "Besöksparkering", "adhoc", goteborgUrl, {
    energy: [price(amount!, AC)], notes: "At visitor car parks, with the app or at the ticket machine. The parking fee is charged separately.",
  })];
}

const uppsalaUrl = "https://uppsalaparkering.se/elladdning/parkera-och-ladda/";

export function parseUppsala(html: string): ParsedTariff[] {
  const [night, nightFrom, nightTo, day, dayFrom, dayTo] = find(consumerText(html), new RegExp(
    String.raw`Laddavgiften är för närvarande ${KWH} nattetid \(kl (\d\d) ?- ?(\d\d)\) och ${KWH} under dagtid \(kl (\d\d) ?- ?(\d\d)\)`),
  "Uppsala Parkering: prices");
  const time = (start: string, end: string) => ({ time: { from: `${start}:00`, to: `${end}:00` } });
  return [tariff("uppsala-parkering", "app", "ChargeNode-appen", "registered", uppsalaUrl, {
    energy: [price(night!, time(nightFrom!, nightTo!)), price(day!, time(dayFrom!, dayTo!))],
    notes: "Paid in the ChargeNode app. The parking fee is charged separately. The page does not say whether the chargers are AC or DC.",
  })];
}

export const goteborg = simple("parkering-goteborg", "Parkering Göteborg", goteborgUrl, parseGoteborg);
export const uppsala = simple("uppsala-parkering", "Uppsala Parkering", uppsalaUrl, parseUppsala);
