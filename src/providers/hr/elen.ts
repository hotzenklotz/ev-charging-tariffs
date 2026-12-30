import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { find, squash, type Provider } from "../../util.ts";
import { croatianDate, eur, exact, readCsv, tariff } from "./common.ts";

const url = "https://elen.hep.hr/";
const HEADER = "Naziv usluge;Mjerna jedinica naplate;Maloprodajna cijena s PDV-om (EUR);Poseban oblik prodaje (DA/NE);" +
  "Naziv posebnog oblika prodaje;Bazna cijena s PDV-om (EUR);Datum bazne cijene";

/** The current price lists: for users of the app and for payment without registration */
export function priceLists(html: string) {
  const $ = cheerio.load(html);
  const link = (title: string) => {
    const found = $("a").toArray().flatMap((a) => {
      const date = squash($(a).text()).match(new RegExp(String.raw`^${title} na snazi od (\d{1,2}\.\d{1,2}\.\d{4})\. \(CSV\)$`))?.[1];
      return date ? [{ url: new URL($(a).attr("href")!, url).href, valid_from: croatianDate(date) }] : [];
    });
    if (found.length !== 1) throw new Error(`HEP ELEN: file "${title}" not found unambiguously`);
    return found[0]!;
  };
  return {
    registered: link("Cjenik usluge punjenja električnih vozila"),
    adhoc: link("Cjenik usluge punjenja električnih vozila za direktno plaćanje"),
  };
}

export function parseElen(csv: string, kind: "registered" | "adhoc", valid_from: string): ParsedTariff {
  const [header, ...rows] = readCsv(csv);
  if (header!.join(";") !== HEADER) throw new Error("HEP ELEN: columns have changed");
  // The file has lost some Croatian letters and the dash.
  const suffix = kind === "adhoc" ? " - Direktno pla.anje" : "";
  const read = (label: string, unit: string) => {
    const pattern = new RegExp(`^${label}${suffix}$`, "u");
    const found = rows.filter((r) => pattern.test(r[0]!));
    if (found.length !== 1) throw new Error(`HEP ELEN: "${label}" not found unambiguously`);
    const [name, actualUnit, price, special] = found[0]!;
    if (actualUnit !== unit || special !== "NE") throw new Error(`HEP ELEN: unexpected unit or special price for "${name}"`);
    return { price: price!, minutes: Number(name!.match(/nakon (\d+) min/)?.[1]) };
  };
  const energy = (place: string, power: string) => read(`Punjenje EV ${place} . priklju.ak nazivne snage ${power}`, "kWh").price;
  const fee = (place: string, power: string) =>
    read(String.raw`Prekomjerno zauzimanje konektora nakon \d+ min besplatnog vremena . ${place} . priklju.ak ${power}`, "minuta");
  const [road, motorway] = ["izvan autocesta", "na autocestama"];
  const [slow, fast, ultra] = ["do 22,1 kW", "od 22,2 kW do 50 kW", "iznad 50 kW"];
  // Every row has to be known, for example a new price above 50 kW off the motorway.
  if (rows.length !== 10) throw new Error("HEP ELEN: number of prices has changed");

  const feeRule = (power: string) => {
    const [low, high] = [fee(road, power), fee(motorway, power)];
    if (low.minutes !== high.minutes || eur(low.price) > eur(high.price)) throw new Error("HEP ELEN: blocking fees have changed");
    return { low: eur(low.price), rule: { per_minute: eur(high.price), after_minutes: high.minutes, max: null } };
  };
  const [slowFee, fastFee, ultraFee] = [feeRule(slow), feeRule(fast), fee(motorway, ultra)];
  if (slowFee.low !== fastFee.low) throw new Error("HEP ELEN: blocking fees off the motorway have changed");
  const range = (power: string) =>
    ({ price: eur(energy(road, power)), price_max: eur(energy(motorway, power)), precision: "range" as const });

  return tariff({
    id: `elen-${kind}`, provider: "elen", kind, name: kind === "adhoc" ? "Direktno plaćanje" : "ELEN aplikacija",
  }, url, {
    valid_from,
    base_fee: null,
    energy: [
      { ...range(slow), power_kw: { up_to: 22.1 } },
      { ...range(fast), power_kw: { over: 22.1, up_to: 50 } },
      exact(energy(motorway, ultra), { power_kw: { over: 50 } }),
    ],
    blocking_fee: { status: "applies", rules: [
      { ...slowFee.rule, power_kw: { up_to: 22.1 } },
      { ...fastFee.rule, power_kw: { over: 22.1, up_to: 50 } },
      { per_minute: eur(ultraFee.price), after_minutes: ultraFee.minutes, max: null, power_kw: { over: 50 } },
    ] },
    notes: "The lower price applies off the motorway, the higher one at motorway locations. " +
      `The blocking fee is the one at motorway locations, elsewhere it is ${slowFee.low} € per minute. Above 50 kW, only a price for motorways is stated.`,
  });
}

export const elen: Provider = {
  id: "elen", name: "HEP ELEN", url,
  load: async (fetchText) => {
    const lists = priceLists(await fetchText(url, "hr"));
    return Promise.all((["registered", "adhoc"] as const).map(async (kind) =>
      parseElen(await fetchText(lists[kind].url, "hr"), kind, lists[kind].valid_from)));
  },
};
