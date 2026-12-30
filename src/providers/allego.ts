import * as cheerio from "cheerio";
import type { ParsedTariff } from "../schema.ts";
import { AC, parseAmount, parsePrice, squash, type Provider } from "../util.ts";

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

export function parseAllego(html: string, feeHtml: string): ParsedTariff[] {
  const feeText = squash(cheerio.load(feeHtml)("body").text());
  const fee = feeText.match(/Startet: nach (\d+) Minuten.{0,100}?Gebühr: (\d+,\d+) € pro Minute/);
  if (!fee) throw new Error("Allego: blocking fee not found");

  const $ = cheerio.load(html);
  const link = $('a[href^="#pricing-"]').filter((_, el) => squash($(el).text()).includes("Deutschland"));
  if (link.length !== 1) throw new Error("Allego: prices for Germany not found unambiguously");
  const columns = $(link.attr("href")!).children(".column").toArray();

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
        base_fee: base ? { amount: parseAmount(base[1]!), per: "month" } : null,
        energy: SPEEDS.map(({ label, rule }) => {
          const cell = cells.find((c) => label.test(squash($(c).text())));
          if (!cell) throw new Error(`Allego: ${label} missing for "${header}"`);
          return { ...parsePrice($(cell).find("h4").text()), ...rule };
        }),
        blocking_fee: {
          status: "possible", rules: [{ current: "DC", per_minute: parseAmount(`${fee[2]} €`), after_minutes: Number(fee[1]), max: null }],
        },
        source: { url, method: "scraped" },
        notes: "Blocking fee only at high power chargers and only for minutes without charging.",
      }],
    };
  });
}

export const allego: Provider = {
  id: "allego", name: "Allego", url,
  load: async (fetchText) => {
    const [html, feeHtml] = await Promise.all([fetchText(url), fetchText(feeUrl)]);
    return parseAllego(html, feeHtml);
  },
};
