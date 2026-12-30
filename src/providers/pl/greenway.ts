import * as cheerio from "cheerio";
import type { BlockingFee, ParsedTariff } from "../../schema.ts";
import { squash, type Provider } from "../../util.ts";
import { exact, find, pln, tariff } from "./common.ts";

const url = "https://greenwaynetwork.com/pl/cennik/";

export function parseGreenway(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const market = $('section.js-priceList-market[data-market-code="pl"]');
  const feeText = squash($('section[data-market-code="pl"]').not(market).text());
  const [acFree, dcFree, rate] = find(feeText,
    /(\d+) min Czas bez opłaty za minuty: złącze AC (\d+) min Czas bez opłaty za minuty: złącze DC (\d+\.\d+ PLN) Stawka za minutę po przekroczeniu darmowego czasu/,
    "GreenWay: blocking fee");
  const [from, to] = find(squash($("body").text()),
    /Obowiązuje w godz\. (\d\d:\d\d)–(\d\d:\d\d)\. W pozostałych godzinach opłaty minutowe nie są naliczane/, "GreenWay: hours of the blocking fee");
  // The full price list (PDF) says that the free hours at night only exist for AC.
  const blocking_fee: BlockingFee = { status: "applies", rules: [
    { current: "AC", per_minute: pln(rate!), after_minutes: Number(acFree), max: null, time: { from: from!, to: to! } },
    { current: "DC", per_minute: pln(rate!), after_minutes: Number(dcFree), max: null },
  ] };

  const plan = (name: string): ParsedTariff => {
    const card = market.find("article").filter((_, el) => squash($(el).find("h3").text()) === `Energia ${name}`);
    if (card.length !== 1) throw new Error(`GreenWay: plan "${name}" not found unambiguously`);
    const values = Object.fromEntries(card.find("dl").toArray().map((dl) => {
      const dd = $(dl).find("dd");
      // During promotions the regular price is crossed out.
      return [squash($(dl).find("dt").text()), squash(dd.find("del").length ? dd.find("del").text() : dd.text())];
    }));
    const value = (label: string) => {
      if (!values[label]) throw new Error(`GreenWay: "${label}" of plan "${name}" not found`);
      return values[label];
    };
    const amount = pln(value("Opłata miesięczna"));
    const promotion = card.find("del").length > 0;
    return tariff({ id: `greenway-${name.toLowerCase()}`, provider: "greenway", name: `Energia ${name}`, kind: amount ? "subscription" : "registered" }, url, [{
      base_fee: amount ? { amount, per: "month" } : null,
      energy: [exact(value("AC"), { current: "AC" }), exact(value("DC"), { current: "DC" })],
      blocking_fee,
      notes: `Own stations only, partner stations have other prices.${promotion ? " Regular price, the page currently also shows a reduced one." : ""}`,
    }]);
  };
  return ["STANDARD", "PLUS", "MAX"].map(plan);
}

export const greenway: Provider = {
  id: "greenway", name: "GreenWay", url,
  load: async (fetchText) => parseGreenway(await fetchText(url, "pl")),
};
