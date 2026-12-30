import * as cheerio from "cheerio";
import { COUNTRIES, type Country } from "../country.ts";
import type { ParsedTariff } from "../schema.ts";
import { AC, pageText, parseAmount, parsePrice, squash, type Provider } from "../util.ts";

const url = "https://www.allego.eu/de/preisgestaltung/";
const feeUrl = "https://www.allego.eu/de/overstay-gebuhr/";

const PLANS = [
  { header: "Allego Plus", id: "allego-plus", kind: "subscription" },
  { header: "Allego Smart", id: "allego-smart", kind: "registered" },
  { header: "Direkt laden & bezahlen", id: "allego-adhoc", kind: "adhoc" },
] as const;

const SPEEDS = [
  { label: /^Ultra-fast Bis zu \d+ kW/, rule: { current: "DC", power_kw: { over: 50 } } },
  { label: /^Schnell Bis zu 50 kW/, rule: { current: "DC", power_kw: { up_to: 50 } } },
  { label: /^Regular Bis zu 22 kW/, rule: AC },
] as const;

export function parseAllego(html: string, feeHtml: string, country: Country): ParsedTariff[] {
  const { german_name, currency } = COUNTRIES[country];
  const feeText = pageText(feeHtml);
  const fee = feeText.match(/Startet: nach (\d+) Minuten und nur für die Minuten, in denen du nicht lädst/);
  // Listed as "Belgien: 0.250 €", "Dänemark: DKK 1.925", "Polen: 1.095 PLN", "Großbritannien: £0,2178" or "Schweden: 2,9375 kr".
  // For newer countries that are not in the list, the page says that the general price applies.
  const listed = feeText.match(/Blockiergebühren für High Power Charger \(HPC\) nach Land(.*?)Blockiergebühren für AC/)?.[1]
    ?.match(new RegExp(`${german_name}: ((?:[A-Z]{3} |£)?\\d+[.,]\\d+(?: ?(?:€|kr|[A-Z]{3}\\b))?)`));
  const general = feeText.match(/Gebühr: (\d+,\d+ €) pro Minute\* \*Diese Gebühr spiegelt den Preis für unser europäisches Netzwerk wider, einschließlich neuerer Standorte wie ([^.]+)\./);
  const rate = listed?.[1] ?? (general?.[2]!.includes(german_name) ? general[1] : undefined);
  if (!fee || !rate) throw new Error("Allego: blocking fee not found");

  // In the Netherlands there is also a fee for AC, partly stated in English.
  const ac = feeText.match(/Ladegerät-Typ: AC \(NL\) Beginn: (\d+) Stunden nach Beginn des Ladevorgangs\* Fee: (€\d+,\d+) per minute\*\* .{0,30}\*Diese Gebühr wird nur zwischen (\d+:\d\d) und (\d+:\d\d) Uhr/);
  if (country === "nl" && !ac) throw new Error("Allego: AC blocking fee not found");
  const acRules = country !== "nl" ? [] : [{
    current: "AC" as const, per_minute: parseAmount(ac![2]!), after_minutes: Number(ac![1]) * 60, max: null,
    time: { from: ac![3]!.padStart(5, "0"), to: ac![4]!.padStart(5, "0") },
  }];

  const $ = cheerio.load(html);
  const link = $('a[href^="#pricing-"]').filter((_, el) => squash($(el).text()).includes(german_name));
  if (link.length !== 1) throw new Error(`Allego: prices for ${german_name} not found unambiguously`);
  const columns = $(link.attr("href")!).children(".column").toArray();

  // Some countries do not have all kinds of chargers, but then they are missing in all plans.
  const speeds = SPEEDS.filter(({ label }) => columns.some((c) => $(c).children().toArray().some((x) => label.test(squash($(x).text())))));
  if (!speeds.length) throw new Error("Allego: no charging speeds found");

  return PLANS.map(({ header, ...meta }) => {
    const column = columns.find((c) => squash($(c).children().first().text()) === header);
    if (!column) throw new Error(`Allego: plan "${header}" missing`);
    const cells = $(column).children().slice(1).toArray();
    const base = squash($(column).text()).match(/Zuzüglich (\d+,\d+ €)\/Monat/);
    if (!!base !== (meta.kind === "subscription")) throw new Error(`Allego: unexpected base fee for "${header}"`);
    return {
      ...meta, provider: "allego", name: header,
      versions: [{
        valid_from: null,
        base_fee: base ? { amount: parseAmount(base[1]!), per: "month", ...(currency === "EUR" ? {} : { currency: "EUR" as const }) } : null,
        energy: speeds.map(({ label, rule }) => {
          const cell = cells.find((c) => label.test(squash($(c).text())));
          if (!cell) throw new Error(`Allego: ${label} missing for "${header}"`);
          return { ...parsePrice($(cell).find("h4").text(), currency), ...rule };
        }),
        blocking_fee: {
          status: "possible", rules: [{ current: "DC", per_minute: parseAmount(rate, currency), after_minutes: Number(fee[1]), max: null }, ...acRules],
        },
        source: { url, method: "scraped" },
        notes: "The DC blocking fee only applies at high power chargers and only for minutes without charging."
          + (acRules.length ? " The AC blocking fee does not apply in some public tenders, e.g. Groningen, Drenthe, Overijssel and Gelderland." : ""),
      }],
    };
  });
}

export const allego = (country: Country): Provider => ({
  id: "allego", name: "Allego", url,
  load: async (fetchText) => {
    const [html, feeHtml] = await Promise.all([fetchText(url), fetchText(feeUrl)]);
    return parseAllego(html, feeHtml, country);
  },
});
