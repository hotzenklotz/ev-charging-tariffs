import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount, parsePrice, squash } from "../../util.ts";
import { exact, find, provider, tariff } from "./common.ts";

/** Izivia (EDF) runs several networks, each with prices of its own. */

const fastUrl = "https://izivia.com/installation-bornes-de-recharge/izivia-bornes-recharge-ultra-rapide-mcdonalds-france";
const expressUrl = "https://izivia.com/installation-bornes-de-recharge/izivia-express";
const lyonUrl = "https://izivia.com/installation-bornes-de-recharge/lyon-borne-de-recharge";

/** The key figures are animated: the text says 0, the value is in an attribute. */
function priceFigure(html: string, label: string): string {
  const $ = cheerio.load(html);
  const found = $(".texte").filter((_, el) => squash($(el).text()).startsWith(label)).prevAll("[data-value]");
  if (found.length !== 1) throw new Error(`Izivia: "${label}" not found unambiguously`);
  return found.attr("data-value")!.replace(" à ", " – ");
}

export function parseIziviaFast(html: string): ParsedTariff[] {
  find(pageText(html), /(à partir de 0,\d+€ en Happy Hour)/, "Izivia Fast: happy hour");
  return [tariff({ id: "izivia-fast-adhoc", provider: "izivia-fast", name: "IZIVIA Fast", kind: "adhoc" }, fastUrl, {
    base_fee: null,
    energy: [{ ...parsePrice(priceFigure(html, "Le prix du kWh sur les stations IZIVIA FAST")), current: "DC" }],
    blocking_fee: { status: "unknown" },
    notes: "At McDonald's restaurants. The lower price applies during happy hours, which the page does not specify.",
  })];
}

export function parseIziviaExpress(html: string): ParsedTariff[] {
  const price = parsePrice(priceFigure(html, "des tarifs attractifs en fonction de la puissance"));
  const [low, high] = find(pageText(html), /Les tarifs sont fixés entre (0,\d+) à (0,\d+ €) TTC par kWh/, "Izivia Express: prices");
  if (parseAmount(`${low} €`) !== price.price || parseAmount(high!) !== price.price_max) throw new Error("Izivia Express: contradictory prices");
  return [tariff({ id: "izivia-express-adhoc", provider: "izivia-express", name: "IZIVIA Express", kind: "adhoc" }, expressUrl, {
    base_fee: null, energy: [{ ...price, current: "DC" }], blocking_fee: { status: "unknown" },
    notes: "Depends on the power of the charger.",
  })];
}

export function parseIziviaGrandLyon(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(Les tarifs indiqués correspondent au montant TTC)/, "Izivia Grand Lyon: VAT");
  const [day, night] = find(text, /Tarifs de Jour \(8h00 - 20h00\) (.+?) Tarifs de Nuit \(20h00 - 8h00\) (.+?) Les tarifs indiqués/, "Izivia Grand Lyon: price tables");
  const cell = String.raw`(\S+€ /kWh) \+(\S+€)/min après (\d+) min`;
  const rows = (table: string) => ["Stations jusqu'à 50 kW", "Stations 100 kW et plus"].map((label) =>
    find(table, new RegExp(`${label} ${cell} ${cell} ${cell}`), `Izivia Grand Lyon: ${label}`));
  const [slow, fast] = rows(day!);
  if (JSON.stringify(rows(day!)) !== JSON.stringify(rows(night!))) throw new Error("Izivia Grand Lyon: fast charging differs between day and night");

  const plans = [
    { id: "adhoc", name: "Visiteur", kind: "adhoc" }, { id: "standard", name: "Pass Standard", kind: "subscription" },
    { id: "frequence", name: "Pass Fréquence", kind: "subscription" },
  ] as const;
  return plans.map(({ id, name, kind }, i) => {
    const [slowPrice, slowFee, slowMin] = slow!.slice(i * 3);
    const [fastPrice, fastFee, fastMin] = fast!.slice(i * 3);
    const base = kind === "adhoc" ? undefined
      : find(text, new RegExp(String.raw`Abonnement ${name.slice(5)} Abonnement à (\d+€) TTC / mois`), `Izivia Grand Lyon: base fee of ${name}`)[0];
    const bands = [{ over: 24, up_to: 50 }, { at_least: 100 }];
    return tariff({ id: `izivia-grand-lyon-${id}`, provider: "izivia-grand-lyon", name, kind }, lyonUrl, {
      base_fee: base ? { amount: parseAmount(base), per: "month" } : null,
      energy: [exact(slowPrice!, { power_kw: bands[0]! }), exact(fastPrice!, { power_kw: bands[1]! })],
      blocking_fee: { status: "applies", rules: [
        { power_kw: bands[0]!, per_minute: parseAmount(slowFee!), after_minutes: Number(slowMin), max: null },
        { power_kw: bands[1]!, per_minute: parseAmount(fastFee!), after_minutes: Number(fastMin), max: null },
      ] },
      notes: "Stations up to 24 kW are missing: they are billed per hour during the day and with a flat fee at night.",
    });
  });
}

export const iziviaFast = provider("izivia-fast", "IZIVIA Fast (McDonald's)", [fastUrl], parseIziviaFast);
export const iziviaExpress = provider("izivia-express", "IZIVIA Express", [expressUrl], parseIziviaExpress);
export const iziviaGrandLyon = provider("izivia-grand-lyon", "IZIVIA Grand Lyon", [lyonUrl], parseIziviaGrandLyon);
