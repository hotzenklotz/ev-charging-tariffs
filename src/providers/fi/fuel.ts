import { find, pageText, parsePrice, type Provider } from "../../util.ts";
import { euros, tariff } from "./common.ts";

/** Fuel station chains, both with prices per station */

const DC = { current: "DC" } as const;

const st1Url = "https://st1.fi/yksityisille/tuotteet/sahkoauton-lataus/hinnasto";
const st1InfoUrl = "https://st1.fi/yksityisille/tuotteet/sahkoauton-lataus";

export function parseSt1(html: string, infoHtml: string) {
  const text = pageText(html);
  find(text, /(asemakohtaiset hinnat sähköauton lataukselle maksaessasi latauksen pankki- tai luottokortilla)/, "St1: kind of price");
  find(pageText(infoHtml), /(eikä aloitusmaksua tai erillisiä lataus- tai pysäköintiaikaan perustuvia maksuja ole)/, "St1: note on fees");
  const prices = [...text.matchAll(/ Hinta (.{1,20}? \/ kWh) \d+ laturia?/g)].map((m) => euros(m[1]!));
  // Every station names its connector, so no price may be missing.
  const stations = text.match(/CCS-liitäntä/g)?.length ?? 0;
  if (stations < 20 || prices.length !== stations) throw new Error(`St1: ${prices.length} prices for ${stations} stations`);
  const [price, price_max] = [Math.min(...prices), Math.max(...prices)];
  return [tariff({ id: "st1-adhoc", provider: "st1", name: "Sähkölatauksen hinnasto", kind: "adhoc" }, st1Url, {
    energy: [price === price_max ? { price, precision: "exact", ...DC } : { price, price_max, precision: "range", ...DC }],
    blocking_fee: { status: "none" },
    notes: `Range over the ${stations} stations of the price list, for payment by card at the charger.`,
  })];
}

export const st1: Provider = {
  id: "st1", name: "St1", url: st1Url,
  load: async (fetchText) => parseSt1(await fetchText(st1Url, "fi"), await fetchText(st1InfoUrl, "fi")),
};

const nesteUrl = "https://www.neste.fi/yksityisille/asemat/neste-my-uusiutuva-lataus";

export function parseNeste(html: string) {
  const text = pageText(html);
  const [range] = find(text, /Latausteho Suurteholataus .{0,60}?Päivähinta (\d+,\d+–\d+,\d+ €\/kWh) \(asemakohtainen, sis\. alv/, "Neste: price range");
  const [night, from, to] = find(text, /Ilta- ja yöhinta (\d+,\d+ €\/kWh) \(klo (\d\d)–(\d\d) valituilla asemilla\)/, "Neste: night price");
  const price = parsePrice(range!);
  if (euros(night!) < price.price) throw new Error("Neste: night price is below the range");
  return [tariff({ id: "neste-adhoc", provider: "neste", name: "Neste MY Uusiutuva Lataus", kind: "adhoc" }, nesteUrl, {
    energy: [{ ...price, ...DC }],
    blocking_fee: { status: "unknown" },
    notes: `Usual range, the price depends on the station. Selected stations cost ${euros(night!)} €/kWh from ${from}:00 to ${to}:00. The page does not distinguish between app and card.`,
  })];
}

export const neste: Provider = {
  id: "neste", name: "Neste", url: nesteUrl,
  load: async (fetchText) => parseNeste(await fetchText(nesteUrl, "fi")),
};
