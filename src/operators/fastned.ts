import * as cheerio from "cheerio";
import { COUNTRIES, type Country } from "../country.ts";
import type { ParsedTariff } from "../schema.ts";
import { cents, parseAmount, squash, type Provider } from "../util.ts";

const url = "https://www.fastnedcharging.com/de/laden/tarife";

export function parseFastned(html: string, country: Country): ParsedTariff[] {
  const { german_name, currency } = COUNTRIES[country];
  const $ = cheerio.load(html);
  const block = (title: string) => {
    const el = $(`.pricing-tables__list[data-country-code="${country.toUpperCase()}"]`).filter((_, e) => squash($(e).find("h2").text()) === title);
    if (el.length !== 1) throw new Error(`Fastned: "${title}" for ${german_name} not found unambiguously`);
    return { price: parseAmount(el.find(".pricing-tables__price").text(), currency), text: squash(el.text()) };
  };
  const tariff = (
    id: string, name: string, kind: ParsedTariff["kind"], price: number, fee: number | null, notes?: string,
  ): ParsedTariff => ({
    id, provider: "fastned", name, kind,
    versions: [{
      valid_from: null,
      base_fee: fee === null ? null : { amount: fee, per: "month" },
      energy: [{ price, precision: "exact", current: "DC" }],
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
      ...(notes ? { notes } : {}),
    }],
  });

  const gold = block("Abo-Preis");
  const fee = gold.text.match(/((?:€|£|[A-Z]{3}) ?\d+,\d+) pro Monat(?: bis (\d+\. \p{L}+ \d{4}))?/u);
  if (!fee) throw new Error("Fastned: Gold base fee not found");

  const standard = block("Standardpreis");
  const app = standard.text.match(/Erhalte (\d+) % Rabatt über die Fastned-App auf den Standardpreis ganz ohne zusätzliche Kosten\. Das Angebot gilt in ([^.]+)\./);
  if (!app) throw new Error("Fastned: app discount not found");
  return [
    tariff("fastned-adhoc", "Standardpreis", "adhoc", standard.price, null),
    ...(app[2]!.includes(german_name)
      ? [tariff("fastned-app", "Fastned app", "registered", cents(standard.price * (1 - Number(app[1]) / 100)), null, `${app[1]} % off the standard price, rounded.`)]
      : []),
    tariff("fastned-gold", "Gold Member", "subscription", gold.price, parseAmount(fee[1]!, currency),
      fee[2] && `The base fee is a promotion until ${fee[2]}.`),
  ];
}

export const fastned = (country: Country): Provider => ({
  id: "fastned", name: "Fastned", url,
  load: async (fetchText) => parseFastned(await fetchText(url), country),
});
