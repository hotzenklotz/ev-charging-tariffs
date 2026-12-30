import type { ParsedTariff } from "../../schema.ts";
import { pageText } from "../../util.ts";
import { chf, find, simple, tariff } from "./common.ts";

const url = "https://www.iwb.ch/servicecenter/oeffentliches-ladenetz/allmend-basel";

export function parseIwb(html: string): ParsedTariff[] {
  const text = pageText(html);
  const fee = String.raw`Nach (\d+) Minuten: (\d+ Rp\.) pro Minute`;
  const [ac, dc50, min50, fee50, dc150, min150, fee150] = find(text, new RegExp(
    String.raw`Allmend Basel-Stadt Ladeleistung Kosten pro kWh Blockiergebühr AC (\d+ Rp\.) Keine DC bis 50 kW (\d+ Rp\.) ${fee} DC bis 150 kW (\d+ Rp\.) ${fee}`), "IWB: prices");
  find(text, /(Die Preise gelten bei Einmalbezahlung mit Kreditkarte oder TWINT sowie bei Bezahlung über den Ladeservice-Anbieter IWB \/ Swisscharge\. Alle angegebenen Preise verstehen sich inklusive MwSt\.)/, "IWB: conditions");
  const slow = { current: "DC", power_kw: { up_to: 50 } } as const;
  const fast = { current: "DC", power_kw: { over: 50, up_to: 150 } } as const;
  return [tariff({ id: "iwb-adhoc", provider: "iwb", name: "Allmend Basel-Stadt", kind: "adhoc" }, url, {
    base_fee: null,
    energy: [
      { price: chf(ac!), precision: "exact", current: "AC" },
      { price: chf(dc50!), precision: "exact", ...slow },
      { price: chf(dc150!), precision: "exact", ...fast },
    ],
    blocking_fee: { status: "applies", rules: [
      { ...slow, per_minute: chf(fee50!), after_minutes: Number(min50), max: null },
      { ...fast, per_minute: chf(fee150!), after_minutes: Number(min150), max: null },
    ] },
    notes: "Stations on public ground in the canton of Basel-Stadt. The same price applies with an IWB / Swisscharge account. No blocking fee for AC.",
  })];
}

export const iwb = simple("iwb", "IWB", url, parseIwb);
