import type { ParsedTariff } from "../../schema.ts";
import { AC, pageText, parseAmount } from "../../util.ts";
import { find, simple, tariff } from "./common.ts";

/** Energy suppliers, car parks and municipal networks */

const DC = { current: "DC" } as const;

const evUrl = "https://www.energyvision.be/nl-be/elektrisch-rijden/de-goedkoopste-snellaadprijs-van-het-land";

export function parseEnergyVision(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [price] = find(text,
    /Met je EnergyVision-laadpas of -app betaal je € [\d,]+\/kWh, .{0,60}EnergyVision (€ [\d,]+ per kWh), incl\. btw Gemiddelde marktprijs/, "EnergyVision: price");
  const [kw, minutes, fee] = find(text,
    /Aan EnergyVision-snelladers vanaf (\d+) kW betaal je na (\d+) minuten (€ [\d,]+) per minuut\./, "EnergyVision: blocking fee");
  return [tariff({ id: "energyvision-card", provider: "energyvision", name: "EnergyVision-laadpas of -app", kind: "registered" }, evUrl, {
    base_fee: null,
    energy: [{ price: parseAmount(price!), precision: "exact", ...DC }],
    blocking_fee: { status: "applies", rules: [
      { ...DC, power_kw: { at_least: Number(kw) }, per_minute: parseAmount(fee!), after_minutes: Number(minutes), max: null },
    ] },
    notes: "Fast chargers only. Other charge points have their own price, shown in the app. Depending on the charge point there may be a start fee.",
  })];
}

const sparkiUrl = "https://sparki.be/elektrisch-rijden/laadpas/";

export function parseSparki(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(Alle prijzen zijn inclusief BTW\. \* Kost\/kWh kan variëren afhankelijk van eventuele energietoeslagen en meerprijzen aangerekend door derden)/, "Sparki: footnote");
  return ["Free", "Go", "Full"].map((name) => {
    const [fee, price] = find(text, new RegExp(
      String.raw`Sparki ${name} (€ [\d,]+) /maand Ultrasnel laden [^€]{0,100}(€ [\d,]+)\*/kWh Ultrasnel laden`), `Sparki: tariff ${name}`);
    const amount = parseAmount(fee!);
    return tariff({ id: `sparki-${name.toLowerCase()}`, provider: "sparki", name: `Sparki ${name}`, kind: amount ? "subscription" : "registered" }, sparkiUrl, {
      base_fee: amount ? { amount, per: "month" } : null,
      energy: [{ price: parseAmount(price!), precision: "from", ...DC }],
      blocking_fee: { status: "unknown" },
      notes: "According to Sparki the price can vary due to energy surcharges and additional costs of third parties.",
    });
  });
}

const interparkingUrl = "https://www.interparking.be/nl/charging/";

export function parseInterparking(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [card, start, other, perMinute] = find(text, new RegExp(
    String.raw`Laadtarieven Met de Pcard\+ Activatiekost Gratis¹ Laadkost (€[\d.,]+/kWh) Connectiekosten Gratis¹ ` +
    String.raw`Zonder de Pcard\+ Activatiekost (€[\d.,]+)¹ Laadkost (€[\d.,]+/kWh) Connectiekosten (€[\d.,]+)/min¹ ²`), "Interparking: prices");
  // The notes below repeat these exceptions.
  find(text, /(¹ Behalve Parking Oudean NV: .{0,120} ² De connectiekosten is niet van toepassing in de parkeergarages van Brussels Airport)/, "Interparking: exceptions");
  const notes = "Parking fees are extra. Parking Oudean has its own prices. The page does not say whether VAT is included.";
  return [
    tariff({ id: "interparking-pcard", provider: "interparking", name: "Pcard+", kind: "registered" }, interparkingUrl, {
      base_fee: null, energy: [{ price: parseAmount(card!), precision: "exact" }], blocking_fee: { status: "none" }, notes,
    }),
    tariff({ id: "interparking-adhoc", provider: "interparking", name: "Zonder de Pcard+", kind: "adhoc" }, interparkingUrl, {
      base_fee: null,
      energy: [{ price: parseAmount(other!), precision: "exact", session_fee: parseAmount(start!) }],
      blocking_fee: { status: "applies", rules: [{ per_minute: parseAmount(perMinute!), after_minutes: 0, max: null }] },
      notes: `${notes} The fee per minute is a connection fee for the whole session, except in the travellers' car parks of Brussels Airport. ` +
        "The provider of the charge card may add costs of their own.",
    }),
  ];
}

const antwerpUrl = "https://www.antwerpenlaadt.be/tarieven";

export function parseAntwerp(html: string): ParsedTariff[] {
  const text = pageText(html);
  const kwh = String.raw`(€ [\d,]+ /kWh) \(incl\. BTW\)`;
  const [dc] = find(text, /SNEL\S* Energietarief (€ [\d,]+ \/ kWh) \(incl\. BTW\) Rotatietarief/, "Antwerpen laadt: DC price");
  const [first] = find(text, new RegExp(`concessie 1 Oplaadprijs: ${kwh}`), "Antwerpen laadt: concession 1");
  const [day, night, morning] = find(text, new RegExp(
    `concessie 2 Van 8\\.00 tot 22\\.00 uur : Oplaadprijs: ${kwh} .{0,200}Van 22\\.00 tot 7\\.00 uur : Oplaadprijs: ${kwh} ` +
    `Van 7\\.00 tot 8\\.00 uur : Oplaadprijs: ${kwh} Kosten van uw laadpas`), "Antwerpen laadt: concession 2").map((p) => parseAmount(p));
  if (day !== morning) throw new Error("Antwerpen laadt: different prices in the morning and during the day");
  if (text.includes("concessie 3")) throw new Error("Antwerpen laadt: unknown concession");
  const rate = String.raw`(€ [\d,]+) / min\. \(incl\. BTW\) Het rotatietarief`;
  const [acFee, dcFee] = find(text, new RegExp(
    `Rotatietarief ${rate} is van toepassing tussen 08:00 - 20:00 en treedt automatisch in werking 30 minuten nadat uw laadsessie is afgelopen\\..*` +
    `Rotatietarief ${rate} treedt automatisch in werking 10 minuten nadat uw laadsessie is afgelopen\\.`), "Antwerpen laadt: blocking fee").map((p) => parseAmount(p));

  /** Depends on the concession the charge point belongs to */
  const both = (a: number, b: number) => a === b
    ? { price: a, precision: "exact" as const }
    : { price: Math.min(a, b), price_max: Math.max(a, b), precision: "range" as const };
  const one = parseAmount(first!);
  return [tariff({ id: "antwerpen-laadt-adhoc", provider: "antwerpen-laadt", name: "Antwerpen laadt", kind: "adhoc" }, antwerpUrl, {
    base_fee: null,
    energy: [
      { ...both(one, day!), ...AC, time: { from: "07:00", to: "22:00" } },
      { ...both(one, night!), ...AC, time: { from: "22:00", to: "07:00" } },
      { price: parseAmount(dc!), precision: "exact", ...DC },
    ],
    // Counts from the end of charging, which the rules cannot express: after_minutes counts from the start of the session.
    blocking_fee: { status: "unknown" },
    notes: `The AC price depends on the concession. Blocking fee: AC ${acFee} €/min from 30 minutes after charging has ended, 08:00-20:00 only; ` +
      `DC ${dcFee} €/min from 10 minutes after charging has ended. The provider of the charge card may add costs of their own.`,
  })];
}

export const energyvision = simple("energyvision", "EnergyVision", evUrl, parseEnergyVision);
export const sparki = simple("sparki", "Sparki", sparkiUrl, parseSparki);
export const interparking = simple("interparking", "Interparking", interparkingUrl, parseInterparking);
export const antwerp = simple("antwerpen-laadt", "Antwerpen laadt (TotalEnergies)", antwerpUrl, parseAntwerp);
