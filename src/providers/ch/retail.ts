import type { ParsedTariff } from "../../schema.ts";
import { pageText, type Provider } from "../../util.ts";
import { chf, chfRange, find, simple, tariff } from "./common.ts";

/** Supermarket and fuel station chains, car dealers */

const migrolUrl = "https://www.migrol.ch/de/rund-ums-fahrzeug/e-ladestationen/oeffentliche-ladestationen/";
const migrolBlogUrl = "https://www.migrol.ch/de/blog/m-charge-preise/";

export function parseMigrol(html: string, blogHtml: string): ParsedTariff[] {
  // "< 22 kW" is meant inclusively: the network consists of stations with 22 kW and more.
  const prices = find(pageText(html), new RegExp(
    String.raw`an unseren M-Charge Ladestationen zu folgenden Preisen \(inkl\. MwSt\.\): CHF/kWh ` +
    ["400", "200", "64", "22"].map((kw) => String.raw`M-Charge < ${kw} kW (CHF \d+\.\d+)`).join(" ") + " Ladevorgang freischalten Ohne Konto "),
    "Migrol: prices").reverse();
  find(pageText(blogHtml), /(Die bisher erhobene Blockiergebühr über \d+ Rp\. pro Minute entfällt vollständig\.)/, "Migrol: statement on the blocking fee");
  const terms = {
    base_fee: null,
    energy: [{ up_to: 22 }, { over: 22, up_to: 64 }, { over: 64, up_to: 200 }, { over: 200, up_to: 400 }]
      .map((power_kw, i) => ({ price: chf(prices[i]!), precision: "exact" as const, power_kw })),
    blocking_fee: { status: "none" as const },
    notes: "Migros and Migrol locations. The page writes \"< 22 kW\" etc., read as \"up to\". The rated power of the station counts.",
  };
  return [
    tariff({ id: "migrol-adhoc", provider: "migrol", name: "M-Charge ohne Konto", kind: "adhoc" }, migrolUrl, terms),
    tariff({ id: "migrol-account", provider: "migrol", name: "M-Charge Konto", kind: "registered" }, migrolUrl, terms),
  ];
}

const lidlUrl = "https://www.lidl.ch/c/de-CH/e-ladesaeulen/s10023632";

export function parseLidl(html: string): ParsedTariff[] {
  const text = pageText(html);
  const parse = (id: string, name: string, kind: ParsedTariff["kind"], intro: string) => {
    const [ac, dc] = find(text, new RegExp(String.raw`${intro} beträgt\*\*: AC: (\d+\.\d+ CHF) DC: (\d+\.\d+ CHF) (?!/)`), `Lidl: ${name}`);
    return tariff({ id, provider: "lidl", name, kind }, lidlUrl, {
      base_fee: null,
      energy: [{ price: chf(ac!), precision: "exact", current: "AC" }, { price: chf(dc!), precision: "exact", current: "DC" }],
      blocking_fee: { status: "unknown" },
      notes: "Stations are only available during store opening hours.",
    });
  };
  return [
    parse("lidl-plus", "Lidl Plus", "registered", "Der Discount-Preis je Kilowattstunde mit Lidl Plus"),
    parse("lidl-adhoc", "Laden ohne App", "adhoc", "Der Preis je Kilowattstunde für das webbasierte Laden"),
  ];
}

const socarUrl = "https://www.socarenergy.ch/de-ch/fuer-private/elektromobilitaet_1.html";

export function parseSocar(html: string): ParsedTariff[] {
  const [road, motorway] = find(pageText(html),
    /Laden im SOCAR Charge Ladenetz: Laden ausserhalb der Autobahn (CHF \d+\.\d+)\/kWh Laden auf der Autobahn (CHF \d+\.\d+)\/kWh Laden bei anderen Betreibern \(Roaming\): \S+ \S+ Fixe Gebühren pro Monat: CHF 0\.00\/Karte Preise inkl\. MWST/,
    "SOCAR: prices");
  return [tariff({ id: "socar-card", provider: "socar", name: "SOCAR Card", kind: "registered" }, socarUrl, {
    base_fee: null,
    energy: [chfRange(road!, motorway!)],
    blocking_fee: { status: "unknown" },
    notes: "The lower price applies off the motorway, the higher one at motorway locations.",
  })];
}

const amagUrl = "https://www.autosense.ch/en/lade-app/promotions";

export function parseAmag(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [since, own, other] = find(text,
    /Your charging rates at selected locations from (\w+ \d+, \d{4}): - (\d+) RP\/kWh for Volkswagen, Audi, SEAT, Škoda, CUPRA and VW commercial vehicles .{0,80}? - (\d+) RP\/kWh for all other vehicles/, "AMAG: prices");
  find(text, /(Valid for customers with a chargeON charging card\/app .{0,60}at all public charging stations and in car parks belonging to the AMAG Group)/, "AMAG: conditions");
  const date = new Date(`${since} UTC`);
  if (isNaN(date.getTime())) throw new Error(`AMAG: cannot read date "${since}"`);
  const terms = (price: string) => ({
    valid_from: date.toISOString().slice(0, 10),
    base_fee: null,
    energy: [{ price: chf(`${price} Rp.`), precision: "exact" as const }],
    blocking_fee: { status: "unknown" as const },
    notes: "With the chargeON app or card, also at participating partners.",
  });
  return [
    tariff({ id: "amag-chargeon", provider: "amag", name: "chargeON", kind: "registered" }, amagUrl, terms(other!)),
    tariff({
      id: "amag-chargeon-group", provider: "amag", name: "chargeON (AMAG brands)", kind: "registered",
      eligibility: { type: "vehicle", description: "Volkswagen, Audi, SEAT, Škoda, CUPRA and VW commercial vehicles imported by AMAG" },
    }, amagUrl, terms(own!)),
  ];
}

export const migrol: Provider = {
  id: "migrol", name: "M-Charge (Migros, Migrol)", url: migrolUrl,
  load: async (fetchText) => parseMigrol(await fetchText(migrolUrl), await fetchText(migrolBlogUrl)),
};
export const lidl = simple("lidl", "Lidl", lidlUrl, parseLidl);
export const socar = simple("socar", "SOCAR Charge", socarUrl, parseSocar);
export const amag = simple("amag", "AMAG (autoSense)", amagUrl, parseAmag);
