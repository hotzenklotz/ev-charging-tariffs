import type { ParsedTariff } from "../../schema.ts";
import { AC, pageText, parsePrice } from "../../util.ts";
import { find, provider, tariff } from "./common.ts";

const url = "https://leplein.fr/";
const helpUrl = "https://aide.leplein.fr/fr/category/paiement-et-facturation-1snrdcq/";

/** Charging stations at Auchan, Decathlon, Leroy Merlin and others */
export function parseLePlein(html: string, helpHtml: string): ParsedTariff[] {
  const [eco, limit, fast, ultra] = find(pageText(html), new RegExp(
    String.raw`Eco Jusqu'à 22 kW .{0,60}?(À partir de \S+ ?€ ?/ ?kWh) .{0,20}?Rapide Jusqu'à (\d+) kW .{0,60}?(À partir de \S+ ?€ ?/ ?kWh) ` +
    String.raw`Ultra Jusqu'à \d+ kW .{0,60}?(À partir de \S+ ?€ ?/ ?kWh) `), "Le Plein: prices");
  const help = pageText(helpHtml);
  find(help, /(Tarifs identiques que vous payiez avec l’application Le Plein ou par carte bancaire)/, "Le Plein: same price with card and app");
  find(help, /(il n’existe aucun frais d’occupation chez Le Plein)/, "Le Plein: statement on idle fees");
  return [tariff({ id: "le-plein-adhoc", provider: "le-plein", name: "Le Plein", kind: "adhoc" }, url, {
    base_fee: null,
    energy: [
      { ...parsePrice(eco!), ...AC },
      { ...parsePrice(fast!), current: "DC", power_kw: { up_to: Number(limit) } },
      { ...parsePrice(ultra!), current: "DC", power_kw: { over: Number(limit) } },
    ],
    blocking_fee: { status: "none" },
    notes: "Same price with the app. Loyalty credit of the participating shops is not included.",
  })];
}

export const lePlein = provider("le-plein", "Le Plein (Auchan, Decathlon, Leroy Merlin)", [url, helpUrl], parseLePlein);
