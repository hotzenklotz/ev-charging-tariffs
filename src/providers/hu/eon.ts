import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { AC, DC_BELOW_150, DC_FROM_150, find, pageText } from "../../util.ts";
import { huf, hungarianDate, provider, tariff } from "./common.ts";

/** Two separate networks: E.ON Drive Infrastructure (EDRI) and the older chargers of E.ON MyEnergy in the drivE.ON app */

const edriTermsUrl = "https://www.edri.com/hu-hu/terms-of-use";
const edriUrl = "https://www.edri.com/hu-hu/tariffs";

const hour = (h: string) => `${h.padStart(2, "0")}:00`;

/** The annex of the terms takes precedence over other pages and is more complete, the price page has to agree with it. */
export function parseEdri(html: string, termsHtml: string): ParsedTariff[] {
  const [text, terms] = [pageText(html), pageText(termsHtml)];
  const kwh = String.raw`11–50 kW teljesítményű AC és DC töltőkön: (\S+) Ft/kWh 51–150 kW teljesítményű DC töltőkön: (\S+) Ft/kWh 151–400 kW teljesítményű HPC töltőkön: (\S+) Ft/kWh`;
  const [since, ...prices] = find(terms, new RegExp(
    String.raw`(\d{4}\. \d{2}\. \d{2})-től érvényben lévő Díjszabás \(ad-hoc töltés esetén\) Teljesítményalapú nappali töltési díjak ${kwh} ` +
    String.raw`Éjszakai kedvezményes tarifa \d+% kedvezmény a nappali ad-hoc töltésnél alkalmazott díjakból, így: ${kwh} `), "E.ON Drive: prices in the terms");
  const [slowFree, slowFee, fastFree, fastFee] = find(terms, new RegExp(
    String.raw`11-50 kW AC és DC töltők esetén a töltés befejezését követően (\d+) perc türelmi idő áll rendelkezésre, ezt követően az üresjárati díj (\S+) Ft/perc kivéve az éjszakai időszakot, amikor Üresjárati Díj nem kerül felszámításra\. ` +
    String.raw`51-400 kW DC és HPC töltők esetén a türelmi idő (\d+) perc, ezt követően az Üresjárati Díj (\S+) Ft/perc ?, napszaktól függetlenül\.`),
  "E.ON Drive: idle fee");
  const [from, to] = find(terms,
    /Éjszakai kedvezmény: (\d+)H és másnap reggel (\d+)H között alkalmazandó kedvezmény, .{0,150}ebben az időszakban indított töltések esetében/, "E.ON Drive: night hours");

  const shown = ["Normál töltés AC és DC: 11-50 kW", "Gyorstöltés DC: 51 - 150 kW", "Ultragyors töltés HPC: 151–400 kW"].map((label) => find(text, new RegExp(
    String.raw`Nappali tarifa ${label} teljesítmény \S+ Ft(?:/ ?perc)? Üresjárati díj \d+ perc Türelmi idő Éjszakai töltési díj: (\S+) Ft/ kWh (?:- Éjszaka nincs üresjárati díj )?Ár helyszíni fizetés esetén (\S+) Ft/kWh`),
  `E.ON Drive: "${label}"`));
  if (prices.join() !== [...shown.map((s) => s[1]), ...shown.map((s) => s[0])].join()) throw new Error("E.ON Drive: price page and terms state different prices");

  const day = { from: hour(to!), to: hour(from!) }, night = { from: hour(from!), to: hour(to!) };
  const powers = [{ power_kw: { up_to: 50 } }, { current: "DC" as const, power_kw: { over: 50, up_to: 150 } }, { current: "DC" as const, power_kw: { over: 150 } }];
  return [tariff({ id: "eon-adhoc", provider: "eon", name: "Helyszíni fizetés", kind: "adhoc" }, edriTermsUrl, {
    valid_from: hungarianDate(since!),
    base_fee: null,
    energy: prices.map((p, i) => ({ price: huf(p), precision: "exact", ...powers[i % 3], time: i < 3 ? day : night })),
    blocking_fee: { status: "applies", rules: [
      { power_kw: { up_to: 50 }, per_minute: huf(slowFee!), after_minutes: Number(slowFree), after_charging: true, max: null, time: day },
      { current: "DC", power_kw: { over: 50 }, per_minute: huf(fastFee!), after_minutes: Number(fastFree), after_charging: true, max: null },
    ] },
    notes: "Paid by bank card or QR code at the charger, prices in the app may differ. The time when the session starts decides between day and night price.",
  })];
}

const driveonUrl = "https://www.eon.hu/hu/e-mobilitas/driveon.html";

export function parseDriveon(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  if (!$('eon-ui-headline[text="Érvényes bruttó árak"]').length) throw new Error("drivE.ON: heading with VAT statement not found");
  // The texts are attributes of custom elements.
  const boxes = $("eon-ui-text-teaser").toArray().map((box) => $(box).find("eon-ui-headline,eon-ui-rte-renderer").toArray()
    .map((e) => pageText($(e).attr("text") ?? $(e).attr("content") ?? "")).join(" "));
  const operator = "az E\\.ON MyEnergy Kft által üzemeltetett töltőberendezéseken";
  const box = (title: string, rest: string) => {
    const pattern = new RegExp(String.raw`^${title} AC/DC töltés esetén (\S+) Ft/kWh UFC töltés esetén (\S+) Ft/kWh ${rest}`);
    return find(boxes.find((b) => pattern.test(b)) ?? "", pattern, `drivE.ON: "${title}"`);
  };
  const [price, ultra, acAfter, acFee, dcAfter, dcFee] = box(String.raw`Eseti ár \(Budapest\)`,
    String.raw`AC töltőn (\d+) perc után: (\S+) Ft/perc DC töltőn (\d+) perc után: (\S+) Ft/perc Érvényes Budapest közigazgatási határán belül ?, ${operator}`);
  const outside = box("Eseti ár", `AC/DC töltőn: percdíj nélkül Érvényes Budapest közigazgatási határán kívül ?, ${operator}`);
  if (outside.join() !== [price, ultra].join()) throw new Error("drivE.ON: prices in and outside Budapest differ");
  return [tariff({ id: "eon-myenergy-app", provider: "eon-myenergy", name: "drivE.ON", kind: "registered" }, driveonUrl, {
    base_fee: null,
    energy: [
      { price: huf(price!), precision: "exact", ...AC },
      { price: huf(price!), precision: "exact", ...DC_BELOW_150 },
      { price: huf(ultra!), precision: "exact", ...DC_FROM_150 },
    ],
    blocking_fee: { status: "possible", rules: [
      { current: "AC", per_minute: huf(acFee!), after_minutes: Number(acAfter), max: null },
      { current: "DC", per_minute: huf(dcFee!), after_minutes: Number(dcAfter), max: null },
    ] },
    notes: "Only chargers operated by E.ON MyEnergy. The blocking fee applies in Budapest only. "
      + "The higher price is for \"UFC\" (ultra fast) chargers, the page does not say from which power, 150 kW is an assumption.",
  })];
}

export const eon = provider("eon", "E.ON Drive", [edriUrl, edriTermsUrl], ([html, terms]) => parseEdri(html!, terms!));
export const eonMyEnergy = provider("eon-myenergy", "E.ON drivE.ON", [driveonUrl], ([html]) => parseDriveon(html!));
