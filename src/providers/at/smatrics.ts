import type { ParsedTariff } from "../../schema.ts";
import { cents, germanDate, pageText, parseAmount, type Provider } from "../../util.ts";
import { AC, applies, DC, EURO, exact, fee, find, monthly, tariff } from "./common.ts";

const url = "https://smatrics.com/de/laden/tarife";
const directUrl = "https://smatrics.com/de/laden/direct-tarife";

const BELOW_80 = { ...DC, power_kw: { below: 80 } };
const FROM_80 = { ...DC, power_kw: { at_least: 80 } };
const FEE_START = String.raw`zzgl\. Blockiergebühr \(für max\. (\d+) Stunden\): ● ${EURO}/Min\. ab (\d+) Min\. an AC-Stationen`;

/** The fee is charged for a limited number of hours. */
const cap = (perMinute: string, hours: string) => cents(parseAmount(perMinute) * 60 * Number(hours));
const after = (minute: string) => Number(minute) - 1;

export function parseSmatrics(html: string, directHtml: string): ParsedTariff[] {
  const text = pageText(html), direct = pageText(directHtml);
  const [since] = find(text, /Alle Angaben inkl\. 20% Umsatzsteuer .{0,300}?Gültig ab (\d+\.\d+\.\d{4})/, "SMATRICS: effective date");
  const card = (id: string, name: string) => {
    const [base, ac, dc, hours, acFee, acMin, slowFee, slowMin, fastFee, fastMin, activation] = find(text, new RegExp(
      String.raw`${name.replace("+", "\\+")} ${EURO} / Monat (?:mit|ohne) .{0,80}?mit Ladekarte AC\* DC\* SMATRICS EnBW & Partnernetze ${EURO} ${EURO} Roaming .{1,20}? ` +
      String.raw`${FEE_START} ● ${EURO}/Min\. ab (\d+) Min\. an DC <80kW ● ${EURO}/Min\. ab (\d+) Min\. an DC >=80kW Einmalige Freischaltgebühr: ${EURO} \*Preis pro kWh`,
    ), `SMATRICS: tariff ${name}`);
    const base_fee = monthly(base!);
    return tariff({ id, provider: "smatrics", name, kind: base_fee ? "subscription" : "registered" }, url, {
      valid_from: germanDate(since!),
      base_fee,
      energy: [exact(ac!, AC), exact(dc!, DC)],
      blocking_fee: applies(
        fee(AC, acFee!, after(acMin!), cap(acFee!, hours!)),
        fee(BELOW_80, slowFee!, after(slowMin!), cap(slowFee!, hours!)),
        fee(FROM_80, fastFee!, after(fastMin!), cap(fastFee!, hours!)),
      ),
      notes: `Also valid in the partner networks. One-time activation fee of ${activation}.`,
    });
  };

  const [ac, dc, hours, acFee, acMin, dcFee, dcMin, directSince] = find(direct, new RegExp(
    String.raw`Charge Direct Simple keine Bindung ohne Roaming keine Ladekarte Preis pro kWh Laden an AC-Stationen ${EURO} Laden an DC-Stationen ${EURO} ` +
    String.raw`${FEE_START} ● ${EURO}/Min\. ab (\d+) Min\. an DC-Stationen .{0,20}?Alle Angaben inkl\. 20% Umsatzsteuer\. Gültig ab (\d+\.\d+\.\d{4})`,
  ), "SMATRICS: tariff Charge Direct Simple");
  return [
    tariff({ id: "smatrics-direct-simple", provider: "smatrics", name: "Charge Direct Simple", kind: "registered" }, directUrl, {
      valid_from: germanDate(directSince!),
      base_fee: null,
      energy: [exact(ac!, AC), exact(dc!, DC)],
      blocking_fee: applies(fee(AC, acFee!, after(acMin!), cap(acFee!, hours!)), fee(DC, dcFee!, after(dcMin!), cap(dcFee!, hours!))),
      notes: "Contract without a charging card.",
    }),
    card("smatrics-simple", "Charge Simple"),
    card("smatrics-roam", "Charge & Roam"),
    card("smatrics-roam-plus", "Charge & Roam+"),
  ];
}

export const smatrics: Provider = {
  id: "smatrics", name: "SMATRICS EnBW", url,
  load: async (fetchText) => parseSmatrics(await fetchText(url), await fetchText(directUrl)),
};
