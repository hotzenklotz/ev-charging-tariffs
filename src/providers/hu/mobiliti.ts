import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { addDays, find, NeedsReview, pageText, squash } from "../../util.ts";
import { huf, hungarianDate, provider, tariff } from "./common.ts";

const base = "https://mobiliti.hu/emobilitas/nyilvanos-toltes/mennyiert-tolthetek-regisztralt-ugyfelkent";
const pricesUrl = `${base}/dijak`;
const vipUrl = `${base}/mobiliti-vip-dijcsomag`;
const overviewUrl = "https://evclub.hu/villanyauto-toltes-ara-toltohalozatok/";
const MAX_AGE_DAYS = 60;

/**
 * Mobiliti publishes its price table only as an image. The prices come from the overview of EV Club Magyarország,
 * the pages of Mobiliti serve to notice when it is outdated.
 */
export function parseMobiliti(pricesHtml: string, vipHtml: string, overviewHtml: string, today: string): ParsedTariff[] {
  const checked = hungarianDate(find(pageText(overviewHtml), /Frissítve: (\d{4}\. \p{L}+ \d{1,2})\./u, "Mobiliti: date of the overview")[0]!);
  if (addDays(checked, MAX_AGE_DAYS) < today) throw new NeedsReview(`Mobiliti: overview is from ${checked}`);
  const [year, month] = find(pricesHtml, /\/Images\/ar-(\d{4})(\d{2})\.png"/, "Mobiliti: image with the price table");
  if (`${year}-${month}` > checked.slice(0, 7)) throw new NeedsReview(`Mobiliti: price table of ${year}-${month} is newer than the overview`);

  const $ = cheerio.load(overviewHtml);
  const table = $("table").first().find("tr").toArray().map((tr) => $(tr).find("th,td").toArray().map((c) => squash($(c).text())));
  if (table[0]?.join("|") !== "Hálózat|AC|DC (gyors)|Ultragyors / HPC|Megjegyzés") throw new Error("Mobiliti: columns of the overview have changed");
  const row = table.find((r) => r[0] === "Mobiliti, regisztrált, a töltők többsége");
  if (!row) throw new Error("Mobiliti: row not found in the overview");
  const [ac, dc, hpc, slow, low, high, hpcLow, hpcHigh] = find(row.slice(1).join("|"),
    /^(\d+)\|(\d+) \(50–150 kW\)\|(\d+) \(150 kW-tól\)\|50 kW alatti DC (\d+), egyes töltőkön (\d+)–(\d+), HPC-n (\d+)–(\d+)$/, "Mobiliti: prices").map(huf);

  const vip = pageText(vipHtml);
  const [fee] = find(vip, /Mobiliti VIP Díjcsomag .{0,40}Ára: (\d+(?: \d{3})?) Ft\/30 nap /, "Mobiliti: price of the VIP plan");
  const [limit] = find(vip, /30 napra szóló, de legfeljebb (\d+(?: \d{3})?) kWh kedvezményes töltést biztosít/, "Mobiliti: limit of the VIP plan");
  const discount = huf(find(vip, /bruttó (\d+) Ft kedvezménnyel tölthetnek a Mobiliti egyéni regisztrációval rendelkező ügyfelei/, "Mobiliti: VIP discount")[0]!);
  const own = huf(find(pageText(pricesHtml), /az ultragyors töltőkön akár (\d+) Ft-ért is elérhető/, "Mobiliti: lowest VIP price")[0]!);
  if (own !== hpc! - discount) throw new NeedsReview(`Mobiliti: ${own} HUF with the VIP plan does not match the overview`);

  const terms = (off: number) => ({
    method: "third_party" as const,
    energy: [
      { price: low! - off, price_max: high! - off, precision: "range" as const, current: "AC" as const },
      { price: low! - off, price_max: high! - off, precision: "range" as const, current: "DC" as const, power_kw: { below: 150 } },
      { price: hpcLow! - off, price_max: hpcHigh! - off, precision: "range" as const, current: "DC" as const, power_kw: { at_least: 150 } },
    ],
    blocking_fee: { status: "unknown" as const },
  });
  const usual = `The price depends on the charger. At most chargers: AC ${ac}, DC below 50 kW ${slow}, DC from 50 kW ${dc}, DC from 150 kW ${hpc} HUF/kWh`;
  return [
    tariff({ id: "mobiliti-registered", provider: "mobiliti", name: "Regisztrált", kind: "registered" }, overviewUrl,
      { base_fee: null, ...terms(0), notes: `${usual}.` }),
    tariff({ id: "mobiliti-vip", provider: "mobiliti", name: "Mobiliti VIP Díjcsomag", kind: "subscription" }, overviewUrl, {
      base_fee: { amount: huf(fee!), per: "month" }, ...terms(discount),
      notes: `${usual}, minus ${discount} HUF/kWh with this plan. No discount at chargers that already have a special price. `
        + `The base fee is per 30 days and covers up to ${limit} kWh.`,
    }),
  ];
}

export const mobiliti = provider("mobiliti", "MVM Mobiliti", [pricesUrl, vipUrl, overviewUrl],
  ([prices, vip, overview], today) => parseMobiliti(prices!, vip!, overview!, today));
