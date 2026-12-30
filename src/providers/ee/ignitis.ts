import * as cheerio from "cheerio";
import { find, parsePrice, squash } from "../../util.ts";
import { simple, tariff } from "./common.ts";

const url = "https://ignitison.ee/hind";

const CLASSES = [
  { name: "Aeglane laadimine", power: "kuni 22 kW", power_kw: { up_to: 22 } },
  { name: "Kiire laadimine", power: "23–149 kW", power_kw: { over: 22, below: 150 } },
  { name: "Ülikiire laadimine", power: "alates 150 kW", power_kw: { at_least: 150 } },
];
const RANGE = String.raw`(\d,\d\d ?[–-] ?\d,\d\d)`;

export function parseIgnitis(html: string) {
  const $ = cheerio.load(html);
  const text = squash($("body").text());
  find(text, /(Märgitud laadimishinnad kehtivad ainult Ignitis ONi laadijates\.)/, "Ignitis ON: scope");
  find(text, /(Hind sisaldab käibemaksu)/, "Ignitis ON: VAT");
  const promotions = new Set<string>();
  const energy = CLASSES.map(({ name, power, power_kw }) => {
    const item = $(".plan-item").filter((_, e) => squash($(e).find("h2").text()) === name);
    if (item.length !== 1) throw new Error(`Ignitis ON: "${name}" not found unambiguously`);
    const badge = squash(item.find(".yellow-badge").text());
    // During a promotion the regular price is struck through.
    const regular = squash(item.find("s").text());
    if (!badge !== !regular) throw new Error(`Ignitis ON: unclear promotion for "${name}"`);
    const [range] = find(squash(item.find(".body").text().replace(/(alates-kuni|€\/kWh)/g, " $1 ")), new RegExp(
      `${power} ?alates-kuni ${badge ? String.raw`\d,\d\d ?[–-] ?\d,\d\d ?` : ""}${RANGE} €/kWh`), `Ignitis ON: price for "${name}"`);
    if (badge && range !== regular) throw new Error(`Ignitis ON: regular price for "${name}" not found`);
    if (badge) promotions.add(badge);
    return { ...parsePrice(`${range} €`), power_kw };
  });
  return [tariff({ id: "ignitis-on-adhoc", provider: "ignitis-on", name: "Laadimistasu", kind: "adhoc" }, url, {
    energy,
    blocking_fee: { status: "unknown" },
    notes: "Range over the stations, the page does not distinguish between app and payment without registration." +
      (promotions.size ? ` Regular price, a promotion with lower prices runs ${[...promotions].join(" and ")}.` : ""),
  })];
}

export const ignitis = simple("ignitis-on", "Ignitis ON", url, parseIgnitis);
