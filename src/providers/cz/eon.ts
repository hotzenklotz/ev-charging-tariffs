import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { squash, type Provider } from "../../util.ts";
import { czk, find, tariff } from "./common.ts";

const url = "https://www.eon-drive.cz/pro-ridice";

const GROUPS = [
  { label: "Skupina 1", range: "0-100", power_kw: { up_to: 100 } },
  { label: "Skupina 2", range: "101-200", power_kw: { over: 100, up_to: 200 } },
  { label: "Skupina 3", range: "201-400", power_kw: { over: 200 } },
];

export function parseEon(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const items = (column: string) => {
    const el = $(".pricelist").children().filter((_, e) => squash($(e).find(".head strong").text()) === column);
    if (el.length !== 1) throw new Error(`E.ON: column "${column}" not found`);
    return el.find(".fields li").toArray().map((e) => squash($(e).text()));
  };
  const labels = items("");
  const hours = (name: string) => {
    const [from, to] = find(labels.join("|"), new RegExp(String.raw`\|${name} tarif - (\d+:\d+) - (\d+:\d+)\|`), `E.ON: hours of "${name}"`);
    return { from: from!.padStart(5, "0"), to: to!.padStart(5, "0") };
  };
  const [day, night] = [hours("Denní"), hours("Noční")];

  const column = (name: string) => {
    const values = items(name);
    if (values.length !== labels.length) throw new Error(`E.ON: rows of "${name}" do not match their labels`);
    const value = (label: string, pattern: RegExp) => find(values[labels.indexOf(label)] ?? "", pattern, `E.ON: ${name}, "${label}"`)[0]!;
    const energy = ([["Denní", day], ["Noční", night]] as const).flatMap(([period, time]) =>
      GROUPS.map(({ label, range, power_kw }) => ({
        price: czk(value(`${label} - ${period} tarif (${range} kW)`, /^(\d+,\d+) Kč \/ kWh$/)), precision: "exact" as const, power_kw, time,
      })));
    return { value, energy };
  };

  const { value, energy } = column("Registrovaný");
  value("Měsíční poplatek za službu", /^(ZDARMA)$/);
  // Applies to both columns, but only the first one states the price per minute.
  find(squash($(".pricelist-wrap").text()), /(V průběhu Nočního tarifu se volné minuty ve Skupině 1 neúčtují)/, "E.ON: night rule");
  const free = (label: string) => Number(value(`${label} Volné minuty`, /^(\d+) minut$/));
  const fee = { per_minute: czk(value("Cena minuty nad rámec volných minut", /^(\d+(?:,\d+)?) Kč \/ minutu$/)), max: null };
  const [slow, medium, fast] = GROUPS.map((g) => g.power_kw);
  return [
    tariff({ id: "eon-registered", provider: "eon", name: "Registrovaný", kind: "registered" }, url, {
      base_fee: null, energy,
      blocking_fee: { status: "applies", rules: [
        { current: "AC", power_kw: slow, ...fee, after_minutes: free("Skupina 1 - AC stanice"), time: day },
        { current: "DC", power_kw: slow, ...fee, after_minutes: free("Skupina 1 - DC stanice"), time: day },
        { power_kw: medium, ...fee, after_minutes: free("Skupina 2") },
        { power_kw: fast, ...fee, after_minutes: free("Skupina 3") },
      ] },
      notes: "The price changes during a session when the tariff period changes. Partner stations (P) set their own prices.",
    }),
    tariff({ id: "eon-adhoc", provider: "eon", name: "Neregistrovaný", kind: "adhoc" }, url, {
      base_fee: null, energy: column("Neregistrovaný").energy, blocking_fee: { status: "unknown" },
      notes: "The price changes during a session when the tariff period changes. Partner stations (P) set their own prices. "
        + "The page lists free minutes, but no price for the minutes beyond.",
    }),
  ];
}

export const eon: Provider = {
  id: "eon", name: "E.ON Drive", url,
  load: async (fetchText) => parseEon(await fetchText(url, "cs")),
};
