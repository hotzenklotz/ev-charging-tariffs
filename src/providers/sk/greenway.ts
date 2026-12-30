import * as cheerio from "cheerio";
import type { BlockingFee, ParsedTariff } from "../../schema.ts";
import { find, squash } from "../../util.ts";
import { eur, exact, simple, tariff } from "./common.ts";

const url = "https://greenwaynetwork.com/sk/cennik/";

export function parseGreenway(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const market = $('section.js-priceList-market[data-market-code="sk"]');
  const info = squash($('[data-market-code="sk"]').not(market).text());
  find(info, /(Uvedené ceny obsahujú DPH)/, "GreenWay: VAT statement");
  const [acFree, dcFree, rate] = find(info,
    /(\d+) min Čas bez nabíjania za minútu: AC konektor (\d+) min Čas bez nabíjania za minútu: DC konektor (\d+\.\d+) € Sadzba za minútu po prekročení bezplatného času/,
    "GreenWay: blocking fee");
  // The sentence reads as if the fee only applied at night. The full price list (PDF) says the opposite:
  // these are the free hours, and only for AC.
  const [nightFrom, nightTo] = find(squash($("body").text()),
    /Platí od (\d\d:\d\d) - (\d\d:\d\d)\. V ostatných hodinách sa neúčtujú minútové poplatky/, "GreenWay: free hours of the blocking fee");
  const blocking_fee: BlockingFee = { status: "applies", rules: [
    { current: "AC", per_minute: eur(rate!), after_minutes: Number(acFree), max: null, time: { from: nightTo!, to: nightFrom! } },
    { current: "DC", per_minute: eur(rate!), after_minutes: Number(dcFree), max: null },
  ] };

  const plan = (name: string): ParsedTariff => {
    const card = market.find("article").filter((_, el) => squash($(el).find("h3").text()).toLowerCase() === `energia ${name}`.toLowerCase());
    if (card.length !== 1) throw new Error(`GreenWay: plan "${name}" not found unambiguously`);
    const values = Object.fromEntries(card.find("dl").toArray().map((dl) => {
      const dd = $(dl).find("dd");
      // During promotions the regular price is crossed out.
      return [squash($(dl).find("dt").text()), squash(dd.find("del").length ? dd.find("del").text() : dd.text())];
    }));
    const value = (label: string) => find(values[label] ?? "", /^(\d+,\d+) €$/, `GreenWay: "${label}" of plan "${name}"`)[0]!;
    const amount = eur(value("Mesačný poplatok"));
    const [free] = find(squash(card.text()), /(\d+) kWh bezplatná energia v sieti GreenWay Slovensko/, `GreenWay: free energy of plan "${name}"`);
    const notes = ["Own stations only, partner stations may have other prices."];
    if (Number(free)) notes.push(`The monthly fee includes ${free} kWh, the prices apply after that.`);
    if (card.find("del").length) notes.push("Regular price, the page currently also shows a reduced one.");
    return tariff({ id: `greenway-${name.toLowerCase()}`, provider: "greenway", name: `Energia ${name}`, kind: amount ? "subscription" : "registered" }, url, {
      base_fee: amount ? { amount, per: "month" } : null,
      energy: [
        exact(value("Štandardné až 25 kW (vrátane)"), { power_kw: { up_to: 25 } }),
        exact(value("Rýchle až 100 kW (vrátane)"), { current: "DC", power_kw: { over: 25, up_to: 100 } }),
        exact(value("Ultra rýchle viac ako 100 kW"), { current: "DC", power_kw: { over: 100 } }),
      ],
      blocking_fee,
      notes: notes.join(" "),
    });
  };
  return ["Standard", "Smart", "Plus", "Max", "Premium"].map(plan);
}

export const greenway = simple("greenway", "GreenWay", url, parseGreenway);
