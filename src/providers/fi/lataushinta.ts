import * as cheerio from "cheerio";
import type { EnergyPrice } from "../../schema.ts";
import { addDays, find, NeedsReview, squash, type Provider } from "../../util.ts";
import { euros, tariff } from "./common.ts";

/**
 * Operators have to report their prices to Fintraffic, which publishes them as open data. lataushinta.fi shows the range per
 * operator, at noon and at 23:00. Only used for large operators that do not publish prices on their own website.
 */
const dcUrl = "https://lataushinta.fi/operaattorit";
const acUrl = "https://lataushinta.fi/operaattorit/tavallinen";

export function parseLataushinta(html: string, slug: string, current: "AC" | "DC", today: string) {
  const $ = cheerio.load(html);
  const what = `lataushinta.fi, ${slug} ${current}`;
  const text = squash($("body").text());
  find(text, current === "DC" ? /(Pikalatauksen hinnat operaattoreittain)/ : /(Tavallisen latauksen hinnat operaattoreittain)/, `${what}: title`);
  find(text, /(Hinnat sisältävät ALV:n\. Ellei toisin mainita, ne ovat hintoja ilman operaattorin sovellusta tai jäsenyyttä\.)/, `${what}: kind of price`);
  const [day, month, year] = find(text, /Päivitetty (\d{1,2})\.(\d{1,2})\.(\d{4}) klo/, `${what}: date`);
  const updated = `${year}-${month!.padStart(2, "0")}-${day!.padStart(2, "0")}`;
  if (today > addDays(updated, 14)) throw new NeedsReview(`${what}: page has not been updated since ${updated}`);

  const row = $(`li[data-name="${slug}"]`);
  if (row.length !== 1) throw new Error(`${what}: not found unambiguously`);
  // data-k names the views an element belongs to: d = day, n = night
  const inView = (selector: string, view: string) => {
    const el = row.find(selector).filter((_, e) => ($(e).attr("data-k") ?? "").split(" ").includes(view));
    if (el.length !== 1) throw new Error(`${what}: ${selector} for "${view}" not found unambiguously`);
    return squash(el.text());
  };
  if (squash(row.find(".opl-u").text()) !== "€/kWh") throw new Error(`${what}: unexpected unit`);
  const bounds = ["d", "n"].flatMap((view) =>
    find(inView(".opl-meta", view), /asemasta riippuen (\d+,\d+)–(\d+,\d+)(?: ·|$)/, `${what}: range`).map((p) => euros(`${p} €`)));
  const typical = euros(`${inView(".opl-v", "d")} €`);
  const energy: EnergyPrice = { price: Math.min(...bounds), price_max: Math.max(...bounds), precision: "range", current };
  if (typical < energy.price || typical > energy.price_max!) throw new Error(`${what}: typical price outside the range`);
  return { energy, typical };
}

const fromLataushinta = (id: string, name: string, currents: ("AC" | "DC")[], extra = ""): Provider => ({
  id, name, url: dcUrl,
  load: async (fetchText, today) => {
    const parsed = [];
    for (const current of currents) parsed.push(parseLataushinta(await fetchText(current === "AC" ? acUrl : dcUrl, "fi"), id, current, today));
    const typical = parsed.map((p) => `${p.typical} €/kWh for ${p.energy.current}`).join(" and ");
    return [tariff({ id: `${id}-adhoc`, provider: id, name: "Ad hoc", kind: "adhoc" }, dcUrl, {
      energy: parsed.map((p) => p.energy),
      blocking_fee: { status: "unknown" },
      notes: `Range over all stations with a known price per kWh, at noon and at 23:00, the median by day is ${typical}.${extra} ` +
        "Data: Fintraffic / digitraffic.fi, license CC BY 4.0, edited by lataushinta.fi.",
    }, "third_party")];
  },
});

export const abc = fromLataushinta("abc", "ABC-lataus", ["AC", "DC"],
  " Each regional cooperative sets its own prices, some stations are cheaper at night. Some stations charge a blocking fee, its amount and start vary.");
export const lidl = fromLataushinta("lidl", "Lidl", ["AC", "DC"], " Charging with the Lidl Plus app can be cheaper.");
export const plugit = fromLataushinta("plugit", "Plugit", ["AC", "DC"],
  " The range includes a few very cheap stations at workplaces. Some stations charge a blocking fee, its amount and start vary.");
export const tesla = fromLataushinta("tesla", "Tesla", ["DC"],
  " The price changes with the time of day. Tesla drivers and members pay less. Congestion fees are possible at busy stations.");
