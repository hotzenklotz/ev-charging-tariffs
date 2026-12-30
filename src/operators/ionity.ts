import * as cheerio from "cheerio";
import { COUNTRIES, type Country } from "../country.ts";
import type { BlockingFee, ParsedTariff } from "../schema.ts";
import { berlinDate, parseAmount, squash, type Provider } from "../util.ts";

const url = "https://www.ionity.eu/de/abonnements";

export function parseIonity(html: string, country: Country, today: string): ParsedTariff[] {
  const { currency } = COUNTRIES[country];
  const german_name = country === "gb" ? "Vereinigtes Königreich" : COUNTRIES[country].german_name;
  const $ = cheerio.load(html);
  const item = $(".combi-pricing_cli").filter((_, el) =>
    squash($(el).find('[fs-cmsfilter-field="country-2"]').text()) === german_name);
  if (item.length !== 1) throw new Error(`Ionity: entry for ${german_name} not found unambiguously`);

  const field = (name: string) => {
    const el = item.find(`[${name}="parent"]`);
    if (el.length !== 1) throw new Error(`Ionity: field ${name} missing`);
    return squash(el.text());
  };

  // Same logic as the script on the page: the annual discount needs a valid end date that has not passed.
  const end = new Date($("[promotion-end-date]").first().attr("promotion-end-date") ?? "");
  const promo = item.find('[discount="true"]').length > 0 && !isNaN(end.getTime()) && berlinDate(end) >= today;
  const annual = (plan: string) => field(promo ? `${plan}-annual-discount-price` : `${plan}-annual-price`);

  const text = field("blocking-fee-text");
  const m = text.match(/ab (\d+(?:,\d+)? [A-Z]{3})\/min ab (\d+) min \(bei Ladestart (\d+)–(\d+) Uhr; max\. ([\d ,]+ [A-Z]{3})\)/);
  if (!m) throw new Error(`Ionity: cannot read blocking fee: "${text}"`);
  const hour = (h: string) => `${h.padStart(2, "0")}:00`;
  const blocking_fee: BlockingFee = {
    status: "possible",
    rules: [{
      per_minute: parseAmount(m[1]!, currency), after_minutes: Number(m[2]), max: parseAmount(m[5]!, currency),
      session_start: { from: hour(m[3]!), to: hour(m[4]!) },
    }],
  };

  const tariff = (
    id: string, name: string, kind: ParsedTariff["kind"], priceField: string, fee: string | null, per: "month" | "year" = "month",
  ): ParsedTariff => ({
    id, provider: "ionity", name, kind,
    versions: [{
      valid_from: null,
      base_fee: fee ? { amount: parseAmount(fee, currency), per } : null,
      energy: [{ price: parseAmount(field(priceField), currency), precision: "from", current: "DC" }],
      blocking_fee,
      source: { url, method: "scraped" },
    }],
  });

  return [
    tariff("ionity-direct", "IONITY Direct", "adhoc", "direct-kwh-price", null),
    tariff("ionity-app", "IONITY App", "registered", "go-kwh-price", null),
    tariff("ionity-motion-monthly", "IONITY Motion (monthly)", "subscription", "motion-monthly-kwh-price", field("motion-monthly-price")),
    tariff("ionity-motion-annual", "IONITY Motion 365 (annual)", "subscription", "motion-annual-kwh-price", annual("motion"), "year"),
    tariff("ionity-power-monthly", "IONITY Power (monthly)", "subscription", "power-monthly-kwh-price", field("power-monthly-price")),
    tariff("ionity-power-annual", "IONITY Power 365 (annual)", "subscription", "power-annual-kwh-price", annual("power"), "year"),
  ];
}

export const ionity = (country: Country): Provider => ({
  id: "ionity", name: "IONITY", url,
  load: async (fetchText, today) => parseIonity(await fetchText(url), country, today),
});
