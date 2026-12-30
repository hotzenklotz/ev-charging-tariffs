import type { ParsedTariff } from "../../schema.ts";
import { pageText } from "../../util.ts";
import { chf, chfRange, find, simple, tariff } from "./common.ts";

/** Successor of MOVE, GOFAST, Swisscharge and the charging network of Energie 360° */
const url = "https://joya.ch/de/privat/angebot";

const POWER = [{ up_to: 22 }, { over: 22, below: 100 }, { at_least: 100 }];
const NOTE = "Some locations are cheaper, e.g. those of Coop. Blocking fees depend on the location and are shown in the app.";

export function parseJoya(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(Alle Preise inkl\. MwSt\. an JOYA Ladestandorten und exkl\. weiterer Preisbestandteile)/, "JOYA: VAT statement");
  const plan = (name: string, heading: string, price: string) => find(text, new RegExp(
    String.raw`${name} (CHF \d+\.\d+) / Monat (?:(?!CHF \d+\.\d+ / Monat).)*?${heading} pro kWh an JOYA Stationen .{0,150}?` +
    String.raw`bis 22 kW ${price} 23 - 99 kW ${price} ab 100 kW ${price} (?!-)`, "i"), `JOYA: plan "${name}"`);
  const blocking_fee = { status: "unknown" as const };

  const [freeFee, ...ranges] = plan("free", "Preis", String.raw`(CHF \d+\.\d+) - (\d+\.\d+)`);
  if (chf(freeFee!) !== 0) throw new Error("JOYA: free has a base fee");
  const [discount] = find(text, /Immer (CHF \d+\.\d+) \/ kWh günstiger als Kreditkartenpreis/, "JOYA: credit card price");
  const free = (surcharge: number) => POWER.map((power_kw, i) => ({ ...chfRange(ranges[2 * i]!, `CHF ${ranges[2 * i + 1]}`, surcharge), power_kw }));

  const subscription = (name: string) => {
    const [fee, ...prices] = plan(name, "Fixpreis", String.raw`(CHF \d+\.\d+)`);
    return tariff({ id: `joya-${name}`, provider: "joya", name: `JOYA ${name}`, kind: "subscription" }, url, {
      base_fee: { amount: chf(fee!), per: "month" },
      energy: POWER.map((power_kw, i) => ({ price: chf(prices[i]!), precision: "exact", power_kw })),
      blocking_fee, notes: NOTE,
    });
  };
  return [
    tariff({ id: "joya-adhoc", provider: "joya", name: "Kreditkarte", kind: "adhoc" }, url,
      { base_fee: null, energy: free(chf(discount!)), blocking_fee, notes: `Calculated: JOYA free plus ${discount} per kWh. ${NOTE}` }),
    tariff({ id: "joya-free", provider: "joya", name: "JOYA free", kind: "registered" }, url,
      { base_fee: null, energy: free(0), blocking_fee, notes: NOTE }),
    subscription("plus"),
    subscription("max"),
  ];
}

export const joya = simple("joya", "JOYA (MOVE, GOFAST, Swisscharge, Energie 360°)", url, parseJoya);
