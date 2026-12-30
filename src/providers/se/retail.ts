import type { ParsedTariff } from "../../schema.ts";
import { find } from "../../util.ts";
import { consumerText, DC, KWH, price, simple, tariff } from "./common.ts";

/** Fuel station chains and supermarkets */

const circlekUrl = "https://www.circlek.se/laddning/priser";

export function parseCircleK(html: string): ParsedTariff[] {
  const [low, high, app, adhoc] = find(consumerText(html), new RegExp(
    String.raw`Priser Circle K laddare Sverige Ultrasnabbladdare DC (\d+)-(\d+) kW Pris via app: ${KWH} Engångsbetalning: ${KWH} Priser roaming`),
  "Circle K: prices");
  const rule = { ...DC, power_kw: { at_least: Number(low), up_to: Number(high) } };
  return [
    tariff("circlek", "app", "Pris via app", "registered", circlekUrl, {
      energy: [price(app!, rule)],
      notes: "The page promises members of the free EXTRA programme the best price, but does not say how much they save.",
    }),
    tariff("circlek", "adhoc", "Engångsbetalning", "adhoc", circlekUrl, { energy: [price(adhoc!, rule)] }),
  ];
}

const okq8Url = "https://www.okq8.se/elbilsladdning/kostnad-ladda-elbil/";

export function parseOkq8(html: string): ParsedTariff[] {
  const text = consumerText(html);
  find(text, /(Priserna som anges i tabellen på den här sidan gäller endast för OKQ8:s egna laddare i Sverige\. .{0,80}Lokala avvikelser kan förekomma)/, "OKQ8: scope");
  const energy = (label: string) => {
    const [low, high, fast, slowPower, slow] = find(text, new RegExp(
      String.raw`${label} Snabbladdning (\d+)-(\d+) kW ${KWH} ${label} Snabbladdning (\d+) kW ${KWH}`), `OKQ8: price "${label}"`);
    return [
      price(slow!, { ...DC, power_kw: { up_to: Number(slowPower) } }),
      price(fast!, { ...DC, power_kw: { at_least: Number(low), up_to: Number(high) } }),
    ];
  };
  const adhoc = energy("Engångsbetalning app/webb");
  const [card] = find(text, new RegExp(String.raw`Kreditkortsläsare på laddstation Snabbladdning \d+-\d+ kW ${KWH}`), "OKQ8: price with a bank card");
  if (price(card!, DC).price !== adhoc[1]!.price) throw new Error("OKQ8: price with a bank card differs from the one-time payment");
  const notes = "Some locations may differ.";
  return [
    tariff("okq8", "app", "Registrerad användare app/webb", "registered", okq8Url, { energy: energy("Registrerad användare app/webb"), notes }),
    tariff("okq8", "adhoc", "Engångsbetalning", "adhoc", okq8Url, { energy: adhoc, notes }),
  ];
}

const st1Url = "https://st1.se/privat/produkter/ladda-bilen/priser";

/** Lowest and highest price of all stations on the page */
export function parseSt1(html: string): ParsedTariff[] {
  const text = consumerText(html);
  const stations = text.split("Ladda bilen blixtsnabbt på St1 ").slice(1);
  if (stations.length < 20) throw new Error(`St1: only ${stations.length} stations found`);
  const prices = stations.map((s) => {
    const [amount] = find(s, new RegExp(String.raw`^.{1,60}? Pris: ${KWH} Antal laddare: \d+ Maximal kapacitet: \d+ kW Uttag: CCS`), `St1: price in "${s.slice(0, 40)}"`);
    return price(amount!, DC);
  }).sort((a, b) => a.price - b.price);
  const [lowest, highest] = [prices[0]!, prices.at(-1)!];
  return [tariff("st1", "adhoc", "St1 Laddning", "adhoc", st1Url, {
    energy: [lowest.price < highest.price ? { ...lowest, price_max: highest.price, precision: "range" } : lowest],
    notes: "Range over all stations of St1, the page lists the price of each.",
  })];
}

const lidlUrl = "https://www.lidl.se/c/ladda-hos-lidl/s10018428";

export function parseLidl(html: string): ParsedTariff[] {
  const [appAc, appDc, ac, dc] = find(consumerText(html), new RegExp(
    `Vad kostar det per kWh att ladda\\? Lidl App AC - ${KWH} DC - ${KWH} Via smartphone AC - ${KWH} DC - ${KWH}`), "Lidl: prices");
  return [
    tariff("lidl", "plus", "Lidl Plus-appen", "registered", lidlUrl, { energy: [price(appAc!, { current: "AC" }), price(appDc!, DC)] }),
    tariff("lidl", "adhoc", "Via smartphone", "adhoc", lidlUrl, { energy: [price(ac!, { current: "AC" }), price(dc!, DC)] }),
  ];
}

export const circlek = simple("circlek", "Circle K", circlekUrl, parseCircleK);
export const okq8 = simple("okq8", "OKQ8", okq8Url, parseOkq8);
export const st1 = simple("st1", "St1", st1Url, parseSt1);
export const lidl = simple("lidl", "Lidl", lidlUrl, parseLidl);
