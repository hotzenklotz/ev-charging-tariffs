import type { ParsedTariff } from "../../schema.ts";
import { pageText, type Provider } from "../../util.ts";
import { czechDate, czk, find, tariff } from "./common.ts";

const url = "https://www.emobilitabrno.cz/cs/cenik-dobijeni";
const hour = (h: string) => `${h.padStart(2, "0")}:00`;

function parseList(text: string) {
  const [since] = find(text, /^(\d+\. \d+\. \d{4}) Typ dobíjení AC AC s registrací AC bez registrace /, "Teplárny Brno: effective date");
  const [feeSince] = find(text, /"Blocking fee" - podmínky platné od (\d+\. \d+\. \d{4}) /, "Teplárny Brno: effective date of the blocking fee");
  const valid_from = [czechDate(since!), czechDate(feeSince!)].sort()[1]!;
  const [acRegistered, acAdhoc] = find(text, /Veřejné AC stanice Tepláren Brno (\S+) Kč\/kWh\* (\S+) Kč\/kWh\*/, "Teplárny Brno: AC price");
  const [dcRows] = find(text, /Typ dobíjení DC DC s registrací DC bez registrace (.*?) Poplatek za blokování/, "Teplárny Brno: DC prices");
  const row = String.raw`Stanice \p{L}+(?: \+ \p{L}+)* (\d+,\d+) Kč/kWh\* (\d+,\d+) Kč/kWh\*`;
  find(dcRows!, new RegExp(`^(${row}(?: ${row})*)$`, "u"), "Teplárny Brno: DC stations");
  const dc = [...dcRows!.matchAll(new RegExp(row, "gu"))].map((m) => [czk(m[1]!), czk(m[2]!)] as const);
  find(text, /(Uvedená cena je včetně DPH)/, "Teplárny Brno: VAT");

  const fee = (current: "AC" | "DC") => {
    const [from, to, free, start, per] = find(text, new RegExp(
      String.raw`Typ dobíjení ${current} (\d+):00 - (\d+):00 hod\. ?- (\d+) volných minut při dobíjení od (\d+)\. minuty dobíjení: (\d+),- Kč/min`), `Teplárny Brno: ${current} blocking fee`);
    if (Number(start) !== Number(free) + 1) throw new Error("Teplárny Brno: contradictory free minutes");
    const time = from === "0" && to === "24" ? {} : { time: { from: hour(from!), to: hour(to!) } };
    return { current, per_minute: czk(per!), after_minutes: Number(free), max: null, ...time };
  };
  const version = (ac: string, dcPrices: number[]): Omit<ParsedTariff["versions"][number], "source"> => {
    const [price, price_max] = [Math.min(...dcPrices), Math.max(...dcPrices)];
    return {
      valid_from, base_fee: null,
      energy: [
        { price: czk(ac), precision: "exact", current: "AC" },
        price === price_max ? { price, precision: "exact", current: "DC" } : { price, price_max, precision: "range", current: "DC" },
      ],
      blocking_fee: { status: "applies", rules: [fee("AC"), fee("DC")] },
      notes: "Temporary introductory prices at single stations are not included.",
    };
  };
  return { registered: version(acRegistered!, dc.map((p) => p[0])), adhoc: version(acAdhoc!, dc.map((p) => p[1])) };
}

export function parseTeplarnyBrno(html: string): ParsedTariff[] {
  const [, ...parts] = pageText(html).split("Pro registrované i neregistrované zákazníky platný od ");
  if (!parts.length) throw new Error("Teplárny Brno: price list not found");
  const lists = parts.map(parseList);
  return [
    tariff({ id: "teplarny-brno-registered", provider: "teplarny-brno", name: "S registrací", kind: "registered" }, url, ...lists.map((l) => l.registered)),
    tariff({ id: "teplarny-brno-adhoc", provider: "teplarny-brno", name: "Bez registrace", kind: "adhoc" }, url, ...lists.map((l) => l.adhoc)),
  ];
}

export const teplarnyBrno: Provider = {
  id: "teplarny-brno", name: "Teplárny Brno", url,
  load: async (fetchText) => parseTeplarnyBrno(await fetchText(url, "cs")),
};
