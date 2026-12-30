import * as cheerio from "cheerio";
import type { BlockingFee, ParsedTariff } from "../../schema.ts";
import { find, squash, type Provider } from "../../util.ts";
import { eur, exact, tariff } from "./common.ts";

const url = "https://greenwaynetwork.com/hr/cjenik/";

export function parseGreenway(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const market = $('section.js-priceList-market[data-market-code="hr"]');
  const info = squash($('[data-market-code="hr"]').not(market).text());
  find(info, /(Navedene cijene uključuju PDV)/, "GreenWay: VAT statement");
  const [acFree, dcFree, rate] = find(info,
    /(\d+) min Vrijeme bez punjenja u minuti: AC priključak (\d+) min Vrijeme bez punjenja u minuti: DC priključak (\d+\.\d+) € Cijena po minuti nakon prekoračenja besplatnog vremena/,
    "GreenWay: blocking fee");
  // According to the full price list (PDF), the free hours only apply to AC.
  const [from, to] = find(squash($("body").text()),
    /\* Vrijedi od (\d\d:\d\d) do (\d\d:\d\d)\. U drugim satima, naplate po minuti ne vrijede/, "GreenWay: hours of the blocking fee");
  const blocking_fee: BlockingFee = { status: "applies", rules: [
    { current: "AC", per_minute: eur(rate!), after_minutes: Number(acFree), max: null, time: { from: from!, to: to! } },
    { current: "DC", per_minute: eur(rate!), after_minutes: Number(dcFree), max: null },
  ] };

  const cards = market.find("article");
  if (cards.length !== 2) throw new Error("GreenWay: number of Croatian plans has changed");
  const plan = (id: string, name: string, kind: ParsedTariff["kind"]) => {
    const card = cards.filter((_, el) => squash($(el).find("h3").text()).toLowerCase() === name.toLowerCase());
    if (card.length !== 1) throw new Error(`GreenWay: plan "${name}" not found unambiguously`);
    const rows = card.find("dl").toArray().map((dl) => {
      const dd = $(dl).find("dd");
      // During promotions the regular price is crossed out.
      return [squash($(dl).find("dt").text()), squash(dd.find("del").length ? dd.find("del").text() : dd.text())] as const;
    });
    if (rows.map(([label]) => label).join() !== "AC,DC") throw new Error(`GreenWay: prices of plan "${name}" have changed`);
    const [ac, dc] = rows.map(([label, value]) => find(value, /^(\d+,\d+) €$/, `GreenWay: "${label}" of plan "${name}"`)[0]!);
    return tariff({ id, provider: "greenway", name, kind }, url, {
      base_fee: null,
      energy: [exact(ac!, { current: "AC" }), exact(dc!, { current: "DC" })],
      blocking_fee,
      notes: "Own stations only, partner stations may have other prices." +
        (card.find("del").length ? " Regular price, the page currently also shows a reduced one." : ""),
    });
  };
  return [
    plan("greenway-standard", "Energia Standard", "registered"),
    plan("greenway-adhoc", "Jednokratno punjenje", "adhoc"),
  ];
}

export const greenway: Provider = {
  id: "greenway", name: "GreenWay", url,
  load: async (fetchText) => parseGreenway(await fetchText(url, "hr")),
};
