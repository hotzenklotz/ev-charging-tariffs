import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { AC, find, pageText, parseAmount, squash, type Provider } from "../../util.ts";

/** Energy suppliers with prices on their own website */

const isk = (text: string) => parseAmount(text, "ISK");
/** "0,5 kr/mín" */
const perMinute = (text: string) => isk(find(text, /^(.+)\/mín$/, `Fee per minute in "${text}"`)[0]!);

const MONTHS = ["janúar", "febrúar", "mars", "apríl", "maí", "júní", "júlí", "ágúst", "september", "október", "nóvember", "desember"];

/** "1. maí 2026" as ISO date */
export function icelandicDate(text: string): string {
  const [day, name, year] = find(text, /^(\d{1,2})\. (\p{L}+) (\d{4})$/u, `Date in "${text}"`);
  const month = MONTHS.indexOf(name!) + 1;
  if (!month) throw new Error(`Cannot read date "${text}"`);
  return `${year}-${String(month).padStart(2, "0")}-${day!.padStart(2, "0")}`;
}

const onUrl = "https://www.on.is/verdskrar";

export function parseOn(html: string): ParsedTariff[] {
  // Most cells are in the page twice, for wide and narrow screens.
  const text = squash(pageText(html).replace(/(?<=^| )(\S+(?: \S+){0,3}) \1(?= |$)/g, "$1"));
  const [table] = find(text,
    /Vöruheiti Orkugjald m\.vsk\. Tímagjald m\.vsk\. Vildarkjör Orkugjald m\.afslætti (Hraðhleðsla DC .+?) Verðskrá áskriftar í Heimahleðslu/, "ON: price table");
  const [dc, dcCustomer, travel, travelFee, travelCustomer, local, localFee, localCustomer] = find(table!, new RegExp(
    String.raw`^Hraðhleðsla DC (\S+ kr/kWh) 0 \d+% afsláttur (\S+ kr/kWh)` +
    ["Ferðahleðsla", "Hverfahleðsla"].map((name) => String.raw` ${name} AC (\S+ kr/kWh) (\S+ kr/mín) \d+% afsláttur (\S+ kr/kWh)`).join("") + "$",
  ), "ON: prices");
  if (travelFee !== localFee) throw new Error("ON: different fees per minute for AC");

  const tariff = (id: string, name: string, dcPrice: string, low: string, high: string): ParsedTariff => ({
    id, provider: "on", name, kind: "registered",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [
        { price: isk(low), price_max: isk(high), precision: "range", current: "AC" },
        { price: isk(dcPrice), precision: "exact", current: "DC" },
      ],
      blocking_fee: { status: "applies", rules: [{ current: "AC", per_minute: perMinute(localFee!), after_minutes: 0, max: null }] },
      source: { url: onUrl, method: "scraped" },
      notes: `AC costs ${low} at Hverfahleðsla (neighbourhood) and ${high} at Ferðahleðsla (travel) stations. AC also has a time fee, the page states no free minutes.`,
    }],
  });
  return [
    tariff("on-standard", "Almenningshleðsla", dc!, local!, travel!),
    {
      ...tariff("on-vildarkjor", "Vildarkjör", dcCustomer!, localCustomer!, travelCustomer!),
      eligibility: { type: "energy_contract", description: "ON household electricity customers" },
    },
  ];
}

const orkusalanUrl = "https://www.orkusalan.is/verdskra";

export function parseOrkusalan(html: string): ParsedTariff[] {
  const text = pageText(html);
  const price = String.raw`(\d+(?:,\d+)? kr\. / kWh)`;
  const [dc, dcCustomer, chademo, chademoCustomer, ac, acCustomer] = find(text, new RegExp(
    "Almenningshleðslustöðvar Verð HleðsluOrka " +
    // The page says kWh instead of kW for AC.
    [String.raw`150–225kW \(CCS-2 tengi\)`, "CHAdeMO-tengi", String.raw`22 kWh? \(Type 2-tengi\)`].map((label) => `${label} ${price} ${price}`).join(" ") +
    String.raw` Viðskiptavinir sem eru í HleðsluOrku fá \d+% afslátt af almenningshleðslustöðvum Orkusölunnar\.`,
  ), "Orkusalan: prices");
  const since = icelandicDate(find(text, /Verðskráin gildir frá (\d+\. \p{L}+ \d{4})/u, "Orkusalan: date")[0]!);

  const tariff = (id: string, name: string, dcPrice: string, chademoPrice: string, acPrice: string): ParsedTariff => {
    const exact = (text: string, rule: Pick<EnergyPrice, "current" | "power_kw">): EnergyPrice => ({ price: isk(text), precision: "exact", ...rule });
    return {
      id, provider: "orkusalan", name, kind: "registered",
      versions: [{
        valid_from: since,
        base_fee: null,
        energy: [exact(acPrice, AC), exact(dcPrice, { current: "DC", power_kw: { at_least: 150, up_to: 225 } })],
        blocking_fee: { status: "unknown" },
        source: { url: orkusalanUrl, method: "scraped" },
        notes: `The DC price is for CCS, CHAdeMO costs ${chademoPrice}. The page states no price for CCS below 150 kW or above 225 kW. ` +
          "It does not mention VAT for public charging.",
      }],
    };
  };
  return [
    tariff("orkusalan-standard", "Almenningshleðslustöðvar", dc!, chademo!, ac!),
    {
      ...tariff("orkusalan-hledsluorka", "HleðsluOrka", dcCustomer!, chademoCustomer!, acCustomer!),
      eligibility: { type: "energy_contract", description: "Household electricity customers with the HleðsluOrka plan" },
    },
  ];
}

const hsorkaUrl = "https://www.hsorka.is/hledslustoedvar/hlada-med-e1/";

export function parseHsOrka(html: string): ParsedTariff[] {
  const [price, fee] = find(pageText(html),
    /Verðskrá er fyrir almenna hleðslu á hleðslustöðvum HS Orku\. Verð frá\. Eining (\d+(?:[.,]\d+)? kr\.) kWst (\d+(?:[.,]\d+)? kr\.) mínúta/, "HS Orka: prices");
  return [{
    id: "hsorka-e1", provider: "hsorka", name: "e1", kind: "registered",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [{ price: isk(price!), precision: "from" }],
      blocking_fee: { status: "applies", rules: [{ per_minute: isk(fee!), after_minutes: 0, max: null }] },
      source: { url: hsorkaUrl, method: "scraped" },
      notes: "Paid with the e1 app or key. The fee per minute is a \"from\" price too. The page does not say whether the prices are for AC or DC and does not mention VAT.",
    }],
  }];
}

export const on: Provider = {
  id: "on", name: "ON (Orka náttúrunnar)", url: onUrl,
  load: async (fetchText) => parseOn(await fetchText(onUrl, "is")),
};
export const orkusalan: Provider = {
  id: "orkusalan", name: "Orkusalan", url: orkusalanUrl,
  load: async (fetchText) => parseOrkusalan(await fetchText(orkusalanUrl, "is")),
};
export const hsorka: Provider = {
  id: "hsorka", name: "HS Orka", url: hsorkaUrl,
  load: async (fetchText) => parseHsOrka(await fetchText(hsorkaUrl, "is")),
};
