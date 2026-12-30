import * as cheerio from "cheerio";
import { addIntermediates } from "../certificates.ts";
import type { ParsedTariff } from "../schema.ts";
import { find, parseAmount, squash, type Provider } from "../util.ts";

export type AtlanteCountry = "it" | "es" | "fr";

const URLS: Record<AtlanteCountry, string> = {
  it: "https://atlante.energy/it/myatlante-app/",
  es: "https://atlante.energy/es/myatlante-app/",
  fr: "https://atlante.energy/fr/myatlante-app/",
};

const COUNTRY_NAME: Record<AtlanteCountry, string> = {
  it: "Italy",
  es: "Spain",
  fr: "France",
};

function dmyDate(text: string): string {
  const [day, month, year] = find(text, /^(\d{2})\/(\d{2})\/(\d{4})$/, `Atlante: date "${text}"`);
  return `${year}-${month}-${day}`;
}

function sectionText($: cheerio.CheerioAPI, country: AtlanteCountry, id: string, pattern?: RegExp): string {
  const all = $(`section[data-country="${country}"][id="${id}"]`);
  const el = pattern ? all.filter((_, e) => pattern.test($(e).text())) : all;
  if (el.length !== 1) throw new Error(`Atlante (${country}): section #${id} not found unambiguously`);
  return squash(el.text());
}

/**
 * Parses the AtlanteGo subscription price from Atlante's localised app page for Italy, Spain or France.
 * Prices without a subscription differ per station and are only shown in the myAtlante app.
 */
export function parseAtlanteGo(html: string, country: AtlanteCountry, today: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const slider = sectionText($, country, "bigCardsSliderBlock");
  const cards = sectionText($, country, "cardsBlock", /€\/kWh/);

  let price: number;
  let cardPrice: number;
  let fee: number;
  let valid_from: string | null = null;

  if (country === "it") {
    const [p, f] = find(slider, /Ricarica a: (\d+,\d+ €\/kWh) .*?solo (\d+,\d+ ?€) al mese/, "Atlante (it): AtlanteGo");
    const [cp] = find(cards, /Miglior tariffa Atlante (\d+,\d+ ?€\/kWh)/, "Atlante (it): card price");
    price = parseAmount(p!);
    cardPrice = parseAmount(cp!);
    fee = parseAmount(f!);
  } else if (country === "fr") {
    const [f, p1, p2] = find(slider, new RegExp(
      String.raw`(?:Dès le \d+(?:er)? \p{L}+ \d{4} : )?(\d+,\d+ €)/mois Rechargez chez Atlante à (\d+,\d+ €/kWh) ` +
      String.raw`.*?Recharge ultra rapide à (\d+,\d+ €/kWh) sur le réseau Atlante en France`, "u"), "Atlante (fr): AtlanteGo");
    const [cp] = find(cards, /Meilleur prix Atlante (\d+,\d+ ?€\/kWh)/, "Atlante (fr): card price");
    price = parseAmount(p1!);
    if (parseAmount(p2!) !== price) throw new Error("Atlante (fr): slider states two different prices");
    cardPrice = parseAmount(cp!);
    fee = parseAmount(f!);
  } else {
    const [date, p, f] = find(slider,
      /(?:Desde el (\d{2}\/\d{2}\/\d{4}), )?recarga con AtlanteGo a (\d+,\d+ €\/kWh) .*?Suscríbete por (\d+,\d+ ?€)\/mes/i,
      "Atlante (es): AtlanteGo");
    const [cp] = find(cards, /Mejor tarifa Atlante (\d+,\d+ ?€\/kWh)/, "Atlante (es): card price");
    price = parseAmount(p!);
    cardPrice = parseAmount(cp!);
    fee = parseAmount(f!);
    if (date) {
      valid_from = dmyDate(date);
      // Until then the page does not state the price that currently applies.
      if (today < valid_from) return [];
    }
  }

  if (cardPrice !== price) throw new Error(`Atlante (${country}): the two sections state different prices`);

  return [{
    id: "atlante-go",
    provider: "atlante",
    name: "AtlanteGo",
    kind: "subscription",
    versions: [{
      valid_from,
      base_fee: { amount: fee, per: "month" },
      energy: [{ price, precision: "exact" }],
      blocking_fee: { status: "unknown" },
      source: { url: URLS[country], method: "scraped" },
      notes: `AtlanteGo subscription at Atlante stations in ${COUNTRY_NAME[country]} (GreenGems ChargeBack not deducted). ` +
        "Prices without a subscription depend on the station and are only shown in the myAtlante app. " +
        "The page does not mention VAT; consumer prices are taken as incl. VAT.",
    }],
  }];
}

export const atlante = (country: AtlanteCountry): Provider => ({
  id: "atlante",
  name: "Atlante",
  url: URLS[country],
  load: async (fetchText, today) => {
    addIntermediates();
    return parseAtlanteGo(await fetchText(URLS[country], country), country, today);
  },
});
