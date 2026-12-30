import type { ParsedTariff } from "../../schema.ts";
import { DC_BELOW_150, DC_FROM_150, pageText } from "../../util.ts";
import { AC, applies, DC, EURO, exact, fee, find, free, KWH, monthly, simple, tariff, unknown } from "./common.ts";

/** Nationwide networks other than SMATRICS and the regional energy suppliers */

const omvUrl = "https://www.omv.at/de/mobilitaet/e-mobilitaet/omv-emotion-tarife";

export function parseOmv(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [table, dcMin, dcFee, acFee, acMin] = find(text, new RegExp(
    String.raw`Alle OMV eMotion Tarife im Überblick Tarif DC bis 149 kW HPC 150-400kW Grundgebühr Zahlung (.{0,400}?) Alle Preise inkl\. MwSt\. ` +
    String.raw`An OMV eMotion DC Stationen gilt nach (\d+) Lademinuten eine Blockiergebühr von ${EURO}/min, bei AC Stationen ${EURO}/min nach (\d+) Lademinuten`,
  ), "OMV: tariff table");
  const blocking_fee = applies(fee(AC, acFee!, Number(acMin)), fee(DC, dcFee!, Number(dcMin)));
  const row = (id: string, name: string, payment: string, adhoc = false) => {
    const [dc, hpc, base] = find(table!, new RegExp(
      `(?:^|Karte am Terminal |eMotion App )${name} ${KWH} ${KWH} (${EURO.slice(1, -1)}/Monat|keine) ${payment}`), `OMV: tariff ${name}`);
    const base_fee = base === "keine" ? null : monthly(base!.replace("/Monat", ""));
    return tariff({ id, provider: "omv", name: `OMV eMotion ${name}`, kind: adhoc ? "adhoc" : base_fee ? "subscription" : "registered" }, omvUrl, {
      base_fee, energy: [exact(dc!, DC_BELOW_150), exact(hpc!, DC_FROM_150)], blocking_fee,
      notes: "The price table does not cover the AC stations.",
    });
  };
  return [
    row("omv-adhoc", "Ad-Hoc", "Karte am Terminal", true),
    row("omv-premium", "Premium", "eMotion App"),
    row("omv-premium-plus", "Premium Plus", "eMotion App"),
    row("omv-pro", "Pro", "eMotion App"),
  ];
}

const oeamtcUrl = "https://www.oeamtc.at/oeamtc-epower/";

export function parseOeamtc(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [ac, dc, hpc, rate, acMin, dcMin] = find(text, new RegExp(
    String.raw`Ladepunkt-Typ ÖAMTC Ladenetz Partnernetz Österreich Partnernetz Ausland\* AC-Ladepunkt ${KWH} .{0,30}?DC-Ladepunkt \(bis 149 kW\) ${KWH} .{0,30}?` +
    String.raw`HPC-Ladepunkt \(ab 150 kW\) ${KWH} .{0,30}?Zzgl\. Belegungsentgelt ${EURO}/Min\. ab (\d+)\. Minute \(AC-Laden\) und ab (\d+)\. Minute \(DC-Laden\)\. ` +
    String.raw`Alle Preisangaben inkl\. Mehrwertsteuer`), "ÖAMTC: tariff");
  const direct = find(text, new RegExp(
    String.raw`Direct Payment Tarife im ÖAMTC ePower Ladenetz: Ladepunkt-Typ Direct Payment AC-Ladepunkt ${KWH} DC-Ladepunkt bis 149 kW ${KWH} ` +
    String.raw`HPC-Ladepunkt ab 150 kW ${KWH} Alle Preisangaben inkl\. Mehrwertsteuer`), "ÖAMTC: Direct Payment");
  const energy = (a: string, b: string, c: string) => [exact(a, AC), exact(b, DC_BELOW_150), exact(c, DC_FROM_150)];
  return [
    tariff({ id: "oeamtc-direct", provider: "oeamtc", name: "Direct Payment", kind: "adhoc" }, oeamtcUrl,
      { base_fee: null, energy: energy(direct[0]!, direct[1]!, direct[2]!), blocking_fee: unknown }),
    tariff({ id: "oeamtc-epower", provider: "oeamtc", name: "ÖAMTC ePower", kind: "registered" }, oeamtcUrl, {
      base_fee: null, energy: energy(ac!, dc!, hpc!),
      blocking_fee: applies(fee(AC, rate!, free(acMin!)), fee(DC, rate!, free(dcMin!))),
      notes: "Also open to drivers who are not members of the ÖAMTC.",
    }),
  ];
}

const daEmobilUrl = "https://www.da-emobil.com/laden-tarife/tarife-roaming/";

export function parseDaEmobil(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [asOf, ac, acFee, acHours, dc, dcFee, dcHours] = find(text, new RegExp(
    String.raw`Stand (\d{2}/\d{4})\. .{0,80}?da emobil-Eigennetz Tarif AC : ${KWH} \+ ${EURO}/Min\. nach (\d+) h\* ` +
    String.raw`Tarif DC : ${KWH} \+ ${EURO}/Min\. nach (\d+) h\*\* \*\) AC-Tarif für den Standort „Alte Hauptpost“`), "da emobil: own network");
  return [tariff({ id: "da-emobil", provider: "da-emobil", name: "da emobil-Eigennetz", kind: "registered" }, daEmobilUrl, {
    base_fee: null,
    energy: [exact(ac!, AC), exact(dc!, DC)],
    blocking_fee: applies(fee(AC, acFee!, Number(acHours) * 60), fee(DC, dcFee!, Number(dcHours) * 60)),
    notes: `With the card or app. The page gives ${asOf} as the date of its prices. A different fee per minute applies at the location Alte Hauptpost in Innsbruck.`,
  })];
}

export const omv = simple("omv", "OMV eMotion", omvUrl, parseOmv);
export const oeamtc = simple("oeamtc", "ÖAMTC ePower", oeamtcUrl, parseOeamtc);
export const daEmobil = simple("da-emobil", "da emobil", daEmobilUrl, parseDaEmobil);
