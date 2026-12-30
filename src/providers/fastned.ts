import * as cheerio from "cheerio";
import type { ParsedTariff } from "../schema.ts";
import { parseAmount, squash, type Provider } from "../util.ts";

const url = "https://www.fastnedcharging.com/de/laden/tarife";

export function parseFastned(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const block = (title: string) => {
    const el = $('.pricing-tables__list[data-country-code="DE"]').filter((_, e) => squash($(e).find("h2").text()) === title);
    if (el.length !== 1) throw new Error(`Fastned: "${title}" for Germany not found unambiguously`);
    return { price: parseAmount(el.find(".pricing-tables__price").text()), text: squash(el.text()) };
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
  const fee = gold.text.match(/(€ ?\d+,\d+) pro Monat(?: bis (\d+\. \p{L}+ \d{4}))?/u);
  if (!fee) throw new Error("Fastned: Gold base fee not found");
  return [
    tariff("fastned-adhoc", "Standardpreis", "adhoc", block("Standardpreis").price, null),
    tariff("fastned-gold", "Gold Member", "subscription", gold.price, parseAmount(fee[1]!),
      fee[2] && `The base fee is a promotion until ${fee[2]}.`),
  ];
}

export const fastned: Provider = {
  id: "fastned", name: "Fastned", url,
  load: async (fetchText) => parseFastned(await fetchText(url)),
};
