import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, squash, type Provider } from "../../util.ts";

/** Fast charging networks with prices on their own website */

const orkanUrl = "https://www.orkan.is/rafmagn/";

export function parseOrkan(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(Allar stöðvar okkar eru hraðhleðslustöðvar)/, "Orkan: fast chargers only");
  find(text, /(hægt að greiða með öllum helstu kredit- og debetkortum)/, "Orkan: card payment");
  const [amount, minutes] = find(text,
    /(\d+(?:,\d+)? kr\.\/kWh)\* á okkar lægsta verði\. Greitt er fyrir hverja kílóvattstund\. Eftir (\d+) mínútur af hleðslu bætist við biðgjald fyrir hverja mínútu sem samsvarar verði einnar kílóvattstundar\./,
    "Orkan: lowest price");
  const [discount] = find(text,
    /Með Orkulyklinum fá viðskiptavinir (\d+) ?kr\. afslátt per kWh á öllum hraðhleðslustöðvum nema lægsta verð stöðvum okkar/, "Orkan: discount");
  const price = parseAmount(amount!, "ISK");
  return [{
    id: "orkan-adhoc", provider: "orkan", name: "Lægsta verðið", kind: "adhoc",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [{ price, precision: "from", current: "DC" }],
      blocking_fee: { status: "applies", rules: [{ current: "DC", per_minute: price, after_minutes: Number(minutes), max: null }] },
      source: { url: orkanUrl, method: "scraped" },
      notes: "Price of the cheapest stations, the page does not state the others. The blocking fee per minute equals the price of one kWh at the station. " +
        `With the Orkulykill key ${discount} kr. less per kWh, but not at the cheapest stations. The page does not mention VAT.`,
    }],
  }];
}

const instavoltUrl = "https://instavolt.is/pricing-terms-and-conditions/";

export function parseInstavolt(html: string): ParsedTariff[] {
  const [app, card] = find(pageText(html), new RegExp(
    "network of rapid and ultra-rapid chargers in Iceland.*" +
    "Customer Type Peak Rate Off-Peak Rate Notes " +
    String.raw`InstaVolt App and InstaVolt RFID Users (\S+ ISK per kWh) \(07:00 – 20:00\)\* N/A Rate applies 24/7 at all locations\. ` +
    String.raw`Contactless & Fleet Accounts (\S+ ISK per kWh) \(all times\) N/A Rate applies 24/7 at all locations\.`,
  ), "InstaVolt: prices");
  const tariff = (id: string, name: string, kind: ParsedTariff["kind"], price: string): ParsedTariff => ({
    id, provider: "instavolt", name, kind,
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [{ price: parseAmount(price, "ISK"), precision: "exact", current: "DC" }],
      blocking_fee: { status: "unknown" },
      source: { url: instavoltUrl, method: "scraped" },
      notes: "The page does not mention VAT.",
    }],
  });
  return [
    tariff("instavolt-adhoc", "Contactless", "adhoc", card!),
    tariff("instavolt-app", "InstaVolt App / RFID", "registered", app!),
  ];
}

const atlantsoliaUrl = "https://www.atlantsolia.is/stodvar/";

/** Price per kWh and page of each station with chargers */
export function atlantsoliaStations(html: string): { price: string; url: string }[] {
  const $ = cheerio.load(html);
  const headers = $("table th").toArray().map((th) => squash($(th).text()));
  if (headers.join("|") !== "Afgreiðslustöð|95 Okt.|Dísel|Rafmagn") throw new Error("Atlantsolía: station table not found");
  const stations = $("table tbody tr").toArray().map((tr) => ({
    price: squash($(tr).find("td").eq(headers.indexOf("Rafmagn")).text()),
    url: new URL($(tr).find("a").attr("href") ?? "", atlantsoliaUrl).href,
  })).filter((s) => s.price);
  if (!stations.length) throw new Error("Atlantsolía: no station with a charging price");
  if (stations.some((s) => !s.url.startsWith(atlantsoliaUrl) || s.url === atlantsoliaUrl)) throw new Error("Atlantsolía: page of a station not found");
  return stations;
}

export function parseAtlantsolia(list: string, pages: string[]): ParsedTariff[] {
  const prices = atlantsoliaStations(list).map((s) => parseAmount(s.price, "ISK"));
  // Station pages show the digits of the price one by one: "6 5 kr./kwh".
  const fees = pages.map((html) => {
    const text = pageText(html);
    const [digits, fee, minutes] = find(text,
      /Stæði ((?:\d ?)+(?:, ?(?:\d ?)+)?)kr\.\/kwh \*(\d+(?:,\d+)? kr\.)\/min eftir (\d+) min hleðslu/, "Atlantsolía: price and blocking fee of a station");
    const types = [...text.matchAll(/ \d+ (\S+) \d+ kW\b/g)].map((m) => m[1]);
    if (!types.length || types.some((t) => t !== "CCS2" && t !== "CHAdeMO")) throw new Error("Atlantsolía: not only DC connectors");
    return { price: parseAmount(`${digits!.replaceAll(" ", "")} kr.`, "ISK"), per_minute: parseAmount(fee!, "ISK"), after_minutes: Number(minutes) };
  });
  const [first] = fees;
  if (!first || fees.length !== prices.length || prices.some((p) => p !== first.price) ||
    fees.some((f) => f.price !== first.price || f.per_minute !== first.per_minute || f.after_minutes !== first.after_minutes))
    throw new Error("Atlantsolía: stations have different prices");
  return [{
    id: "atlantsolia-standard", provider: "atlantsolia", name: "Rafmagn", kind: "registered",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [{ price: first.price, precision: "exact", current: "DC" }],
      blocking_fee: { status: "applies", rules: [{ current: "DC", per_minute: first.per_minute, after_minutes: first.after_minutes, max: null }] },
      source: { url: atlantsoliaUrl, method: "scraped" },
      notes: "Same price at all stations with chargers. The pages do not say how to pay and do not mention VAT.",
    }],
  }];
}

export const orkan: Provider = {
  id: "orkan", name: "Orkan", url: orkanUrl,
  load: async (fetchText) => parseOrkan(await fetchText(orkanUrl, "is")),
};
export const instavolt: Provider = {
  id: "instavolt", name: "InstaVolt", url: instavoltUrl,
  load: async (fetchText) => parseInstavolt(await fetchText(instavoltUrl, "is")),
};
export const atlantsolia: Provider = {
  id: "atlantsolia", name: "Atlantsolía", url: atlantsoliaUrl,
  load: async (fetchText) => {
    const list = await fetchText(atlantsoliaUrl, "is");
    const pages: string[] = [];
    for (const { url } of atlantsoliaStations(list)) pages.push(await fetchText(url, "is"));
    return parseAtlantsolia(list, pages);
  },
};
