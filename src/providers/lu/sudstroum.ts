import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { AC, pageText, parseAmount, squash, type Provider } from "../../util.ts";

const newsUrl = "https://www.sudstroum.lu/en/documents-information/news/";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Prices are only announced in the news, newest first. */
export function latestNews(html: string): string {
  const $ = cheerio.load(html);
  const news = $("a.box-news").toArray().find((a) =>
    /(e-mobility|charging).*(price|tariff|rate)|(price|tariff|rate).*(e-mobility|charging)/i.test(squash($(a).find("h3").text())));
  const url = news && $(news).attr("href");
  if (!url?.startsWith("https://www.sudstroum.lu/")) throw new Error("Sudstroum: no news about charging prices found");
  return url;
}

export function parseSudstroum(html: string, url: string): ParsedTariff[] {
  const text = pageText(html);
  const since = text.match(/from (\p{L}+) (\d+) ?(?:st|nd|rd|th)? ?, (\d{4}), Sudstroum will apply .{0,40}tariff prices for the use of public charging stations/u);
  const m = text.match(/Client Type Tarifs Chargy \( ?AC\) Tarifs Super Chargy \( ?DC\) All customers \(1, 3\) (\d+\.\d+ ct)s \/ kWh (\d+\.\d+ ct)s \/ kWh \(1\) Annual fee for Energy Customer: (\d+\.\d+ €) \(3\) VAT included/);
  const month = MONTHS.indexOf(since?.[1] ?? "") + 1;
  if (!m || !month) throw new Error("Sudstroum: prices not found");
  return [{
    id: "sudstroum-card", provider: "sudstroum", name: "E-MOB-KAART", kind: "subscription",
    eligibility: { type: "energy_contract", description: "Sudstroum energy customers" },
    versions: [{
      valid_from: `${since![3]}-${String(month).padStart(2, "0")}-${since![2]!.padStart(2, "0")}`,
      base_fee: { amount: parseAmount(m[3]!), per: "year" },
      energy: [
        { price: parseAmount(m[1]!), precision: "exact", ...AC },
        { price: parseAmount(m[2]!), precision: "exact", current: "DC" },
      ],
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
      notes: "Applies at Chargy and SuperChargy stations. The price per kWh is the same for all customers, but the annual fee is only stated for energy customers.",
    }],
  }];
}

export const sudstroum: Provider = {
  id: "sudstroum", name: "Sudstroum", url: "https://www.sudstroum.lu/en/products/electromobility/",
  load: async (fetchText) => {
    const url = latestNews(await fetchText(newsUrl, "en"));
    return parseSudstroum(await fetchText(url, "en"), url);
  },
};
