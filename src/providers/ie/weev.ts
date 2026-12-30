import * as cheerio from "cheerio";
import type { FeeRule, ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, squash, type Provider } from "../../util.ts";
import { outside, table, tariff, window } from "./irish.ts";

const url = "https://weev.ie/our-network/driver-resources/our-tariffs";
const promotionsUrl = "https://weev.ie/promotions";

export function parseWeev(html: string, promotionsHtml: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const tab = $('tab[name="Republic of Ireland"]');
  const cell = table($, tab.find("table"), "Weev");
  // text() leaves out HTML comments. One of them contains a connection charge, which applies again if it becomes visible.
  const text = squash(tab.text());
  if (/connection charge/i.test(text)) throw new Error("Weev: connection charge is back");
  const [per, minutes, nightPer, nightHours] = find(text,
    /An overstay fee of (€\d+\.\d+) per min after (\d+) minutes will be incurred on our Rapid and Ultra Rapid chargers\. Night Rate: An overstay fee of (€\d+\.\d+) per minute after (\d+) hours will be incurred on Rapid and Ultra Rapid chargers\./,
    "Weev: overstay fees");

  const promotions = pageText(promotionsHtml);
  const [fee, memberAc, appAc, memberDc, appDc] = find(promotions,
    /My Weev Member Subscription Only £\d+\.\d+ \/ (€\d+\.\d+) per month .*? AC CHARGING ROI (€\d+\.\d+) \(vs (€\d+\.\d+)\) DC CHARGING ROI (€\d+\.\d+) \(vs (€\d+\.\d+)\)/, "Weev: membership");
  const [nightPrice, hours] = find(promotions,
    /Night Rate Save up to .{0,120}? RAPID AND ULTRA RAPID £\d+\.\d+ \/ (€\d+\.\d+) Terms & Conditions .{0,120}?Exclusively for My Weev App customers\. From (\d+pm - \d+am) \(Max stay \d+ hours\) ?Only available on Weev branded chargers and at participating locations only\./,
    "Weev: conditions of the night rate");
  const night = window(hours!);

  const nightColumn = `Weev Night Rate ${hours!.replaceAll(" ", "")}`;
  for (const column of ["My Weev App", "My Weev Member", "Contactless", nightColumn])
    if (cell("AC ORCS", column) !== "-") throw new Error("Weev: new price for AC ORCS");
  if (cell("AC Charging", nightColumn) !== "-") throw new Error("Weev: new night price for AC");
  const offPeak = parseAmount(cell("DC Charging", nightColumn));
  if (offPeak !== parseAmount(nightPrice!)) throw new Error("Weev: contradictory night prices");

  const read = (column: string, ac?: string, dc?: string) => {
    const prices = [parseAmount(cell("AC Charging", column)), parseAmount(cell("DC Charging", column))] as const;
    if (ac && dc && (parseAmount(ac) !== prices[0] || parseAmount(dc) !== prices[1])) throw new Error(`Weev: contradictory prices for "${column}"`);
    return prices;
  };
  const source = { url, method: "scraped" } as const;
  const day: FeeRule = { current: "DC", per_minute: parseAmount(per!), after_minutes: Number(minutes), max: null };
  const withApp = ([ac, dc]: readonly [number, number]) => ({
    energy: [
      { price: ac, precision: "exact" as const, current: "AC" as const },
      { price: dc, precision: "exact" as const, current: "DC" as const, time: outside(night) },
      // The night rate only applies at some locations.
      { price: offPeak, price_max: dc, precision: "range" as const, current: "DC" as const, time: night },
    ],
    blocking_fee: { status: "applies" as const, rules: [
      { ...day, session_start: outside(night) },
      { ...day, per_minute: parseAmount(nightPer!), after_minutes: Number(nightHours) * 60, session_start: night },
    ] },
    source,
    notes: "The night rate is only available at participating locations shown in the app, elsewhere the day price applies.",
  });
  return [
    tariff({ id: "weev-app", provider: "weev", name: "My Weev App", kind: "registered" }, withApp(read("My Weev App", appAc, appDc))),
    tariff({ id: "weev-member", provider: "weev", name: "My Weev Member", kind: "subscription" }, {
      ...withApp(read("My Weev Member", memberAc, memberDc)), base_fee: { amount: parseAmount(fee!), per: "month" },
    }),
    tariff({ id: "weev-adhoc", provider: "weev", name: "Contactless", kind: "adhoc" }, {
      energy: read("Contactless").map((price, i) => ({ price, precision: "exact", current: i ? "DC" : "AC" })),
      blocking_fee: { status: "applies", rules: [day] },
      source,
    }),
  ];
}

export const weev: Provider = {
  id: "weev", name: "Weev", url,
  load: async (fetchText) => parseWeev(await fetchText(url, "en"), await fetchText(promotionsUrl, "en")),
};
