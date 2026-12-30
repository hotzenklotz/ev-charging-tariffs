import type { FeeRule, ParsedTariff } from "../../schema.ts";
import { pageText, type Provider } from "../../util.ts";
import { czk, find, tariff } from "./common.ts";

const url = "https://www.pre.cz/cs/domacnosti/emobilita/verejne-dobijeni/";
const adhocUrl = `${url}chci-dobijet-jednorazove/`;
const tariffUrl = (name: string) => `${url}pre-charge-${name.toLowerCase()}/`;
const NAMES = ["Start", "Silver", "Gold", "Platinum", "Night"];

const CLASSES = [
  { current: "AC", power_kw: { up_to: 49 } },
  { current: "DC", power_kw: { up_to: 149 } },
  { current: "DC", power_kw: { over: 149 } },
] as const;

function prices(text: string, what: string) {
  const net = String.raw`\d+(?:,\d+)? Kč bez DPH`;
  const [table] = find(text, /Dobíjení (AC \(do 49 kW\) DC \(do 149 kW\) UFC \(nad 149 kW\) Cena za kWh .*?) (?:Objednat čip|Postup dobíjení)/, `${what}: price table`);
  const energy = find(table!, new RegExp(String.raw`Cena za kWh ${`(\\S+) Kč/kWh ${net} `.repeat(3)}Cena za stání`), `${what}: prices`);
  const free = String.raw`do (\d+) (hod|min)\. zdarma (?:od (\d+:\d+) do (\d+:\d+) zdarma )?poté (\S+) Kč/min, ${net}`;
  const fees = find(table!, new RegExp(String.raw`Cena za stání u dobíjecí stanice ${free} ${free} ${free}$`), `${what}: blocking fee`);
  const rules = CLASSES.map((rule, i): FeeRule => {
    const [time, unit, nightFrom, nightTo, per] = fees.slice(i * 5, i * 5 + 5);
    return {
      ...rule, per_minute: czk(per!), after_minutes: Number(time) * (unit === "hod" ? 60 : 1), max: null,
      ...(nightFrom ? { time: { from: nightTo!.padStart(5, "0"), to: nightFrom } } : {}),
    };
  });
  return {
    energy: CLASSES.map((rule, i) => ({ price: czk(energy[i]!), precision: "exact" as const, ...rule })),
    blocking_fee: { status: "applies" as const, rules },
  };
}

export function parsePreTariff(html: string, name: string): ParsedTariff {
  const text = pageText(html), what = `PRE ${name}`;
  const [fee] = find(text, new RegExp(
    String.raw`PRE CHARGE ${name.toUpperCase()} .*Ceny platí při dobíjení v síti PRE POINT Stálé platby Měsíční Poplatek za tarif (\S+) Kč \S+ Kč bez DPH Dobíjení`), `${what}: base fee`);
  const customers = text.includes("Exkluzivně pro zákazníky odebírající energii od Skupiny PRE");
  if (customers !== (name === "Gold")) throw new Error(`${what}: eligibility has changed`);
  const terms = prices(text, what);
  return tariff({
    id: `pre-${name.toLowerCase()}`, provider: "pre", name: `PRE CHARGE ${name.toUpperCase()}`,
    kind: fee === "0" ? "registered" : "subscription",
    ...(customers ? { eligibility: { type: "energy_contract", description: "Energy customers of the PRE group" } } : {}),
  }, tariffUrl(name), {
    base_fee: fee === "0" ? null : { amount: czk(fee!), per: "month" },
    ...terms,
    ...(terms.blocking_fee.rules.some((r) => r.time) ? { notes: "The free AC minutes do not run during the free night hours." } : {}),
  });
}

export const parsePreAdhoc = (html: string): ParsedTariff =>
  tariff({ id: "pre-adhoc", provider: "pre", name: "Jednorázové dobíjení", kind: "adhoc" }, adhocUrl,
    { base_fee: null, ...prices(pageText(html), "PRE ad hoc") });

export const pre: Provider = {
  id: "pre", name: "PRE POINT", url,
  load: async (fetchText) => {
    const tariffs: ParsedTariff[] = [];
    for (const name of NAMES) tariffs.push(parsePreTariff(await fetchText(tariffUrl(name), "cs"), name));
    return [...tariffs, parsePreAdhoc(await fetchText(adhocUrl, "cs"))];
  },
};
