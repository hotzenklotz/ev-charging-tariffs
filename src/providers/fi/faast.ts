import { cents, find, pageText, type Provider } from "../../util.ts";
import { euros, exact, tariff } from "./common.ts";

/** Faast and Autoliitto (automobile club), whose members charge cheaper at both networks */

const DC = { current: "DC" } as const;
const AC = { current: "AC" } as const;
const PLUS_MEMBERS = { type: "membership", description: "Autoliitto Plus or Premium members" } as const;

const faastUrl = "https://faast.fi/latauksen-hinta";

export function parseFaast(html: string) {
  const text = pageText(html);
  const kwh = String.raw`(\d+[.,]\d+ ?€\/kWh)`;
  const [dc] = find(text, new RegExp(`normaalihinta kaikilla Faastin latausasemilla on ${kwh}`), "Faast: DC price");
  const [dcApp] = find(text, new RegExp(`Rekisteröitymällä Faastin asiakkaaksi lataat etuhintaan ${kwh} kaikilla asemillamme`), "Faast: DC price for customers");
  const [ac, acApp] = find(text, new RegExp(
    `AC-lataus, sen normaalihinta on ${kwh}\\. Etuhinta Motonetin kanta-asiakkaille ja Faastin rekisteröityneille asiakkaille on ${kwh}`), "Faast: AC prices");
  const [discount] = find(text, /Autoliiton Plus- ja Premium-jäsenet saavat latausasemillamme (\d+ snt\/kWh) alennuksen latauksen normaalista hinnasta/, "Faast: Autoliitto discount");
  const unknown = { status: "unknown" } as const;
  return [
    tariff({ id: "faast-adhoc", provider: "faast", name: "Normaalihinta", kind: "adhoc" }, faastUrl,
      { energy: [exact(ac!, AC), exact(dc!, DC)], blocking_fee: unknown }),
    tariff({ id: "faast-registered", provider: "faast", name: "Etuhinta", kind: "registered" }, faastUrl, {
      energy: [exact(acApp!, AC), exact(dcApp!, DC)], blocking_fee: unknown,
      notes: "For registered Faast customers with the Virta app. Members of Motonet's free loyalty programme get the same prices at the Motonet stations.",
    }),
    tariff({ id: "faast-autoliitto", provider: "faast", name: "Autoliiton jäsenet", kind: "registered", eligibility: PLUS_MEMBERS }, faastUrl, {
      energy: [{ price: cents(euros(dc!) - euros(discount!)), precision: "exact", ...DC }], blocking_fee: unknown,
      notes: `Calculated: ${euros(discount!)} €/kWh off the normal price. Autoliitto states the discount for DC only.`,
    }),
  ];
}

export const faast: Provider = {
  id: "faast", name: "Faast", url: faastUrl,
  load: async (fetchText) => parseFaast(await fetchText(faastUrl, "fi")),
};

const autoliittoUrl = "https://www.autoliitto.fi/jasenedut/autoliiton-lataus/";

export function parseAutoliitto(html: string) {
  const text = pageText(html);
  const price = (current: string) => String.raw`${current}-lataushinta (\d+ snt\/kWh) \(norm\. (\d+ snt\/kWh)\)`;
  const [acMember, ac, acFee, dcMember, dc, dcFee] = find(text, new RegExp(
    String.raw`Autoliiton Plus- ja Premium-jäsenille Autoliiton latausasemilla ${price("AC")} ` +
    String.raw`90 minuutin yhtäjaksoisen latauksen jälkeen lataushinnan päälle tulee (\d+ snt)\/tunti lisämaksu ${price("DC")} ` +
    String.raw`60 minuutin yhtäjaksoisen latauksen jälkeen lataushinnan päälle tulee (\d+ snt)\/minuutti lisämaksu`), "Autoliitto: prices");
  const [card, cardFee] = find(text,
    /Virran kertamaksulla tai maksupäätteellä, DC-lataushinta on (\d+ snt\/kWh) ja yli 60 minuutin yhtäjaksoisen latauksen jälkeen lataushinnan päälle tulee (\d+ snt)\/minuutti lisämaksu/, "Autoliitto: card price");

  const dcRule = (fee: string) => ({ ...DC, per_minute: euros(fee), after_minutes: 60, max: null });
  const fees = { status: "applies" as const, rules: [
    { ...AC, per_minute: Math.round((euros(acFee!) / 60) * 1e4) / 1e4, after_minutes: 90, max: null }, dcRule(dcFee!),
  ] };
  return [
    tariff({ id: "autoliitto-adhoc", provider: "autoliitto", name: "Kertamaksu", kind: "adhoc" }, autoliittoUrl, {
      energy: [exact(card!, DC)], blocking_fee: { status: "applies", rules: [dcRule(cardFee!)] },
      notes: "One-time payment with Virta or by card, the page only states the DC price.",
    }),
    tariff({ id: "autoliitto-registered", provider: "autoliitto", name: "Normaalihinta", kind: "registered" }, autoliittoUrl, {
      energy: [exact(ac!, AC), exact(dc!, DC)], blocking_fee: fees,
      notes: "Normal price stated next to the member price. It can differ by customer account and payment method.",
    }),
    tariff({ id: "autoliitto-member", provider: "autoliitto", name: "Jäsenhinta", kind: "registered", eligibility: PLUS_MEMBERS }, autoliittoUrl, {
      energy: [exact(acMember!, AC), exact(dcMember!, DC)], blocking_fee: fees,
    }),
  ];
}

export const autoliitto: Provider = {
  id: "autoliitto", name: "Autoliitto", url: autoliittoUrl,
  load: async (fetchText) => parseAutoliitto(await fetchText(autoliittoUrl, "fi")),
};
