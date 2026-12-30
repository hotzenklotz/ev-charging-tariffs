import type { ParsedTariff } from "../../schema.ts";
import { AC, cents, pageText, type Provider } from "../../util.ts";
import { exact, find, perMinute, pln, polishDate, tariff } from "./common.ts";

/** Operators with their prices as plain text on one page */

const kauflandUrl = "https://sklep.kaufland.pl/uslugi/stacje-ladowania.html";

export function parseKauflandPl(html: string): ParsedTariff[] {
  const [ac, dc] = find(pageText(html),
    /Stawki cenowe za ładowanie na naszych stacjach wynoszą: ładowanie AC: (\S+ zł\/kWh) z VAT ładowanie DC: (\S+ zł\/kWh) z VAT/, "Kaufland: prices");
  return [tariff({ id: "kaufland-adhoc", provider: "kaufland", name: "Stawki cenowe", kind: "adhoc" }, kauflandUrl, [{
    base_fee: null, energy: [exact(ac!, { current: "AC" }), exact(dc!, { current: "DC" })], blocking_fee: { status: "unknown" },
    notes: "The page states one price and does not distinguish between app and card.",
  }])];
}

const eleportUrl = "https://eleport.com/pl/ladowanie/";

export function parseEleport(html: string): ParsedTariff[] {
  // Only the prices for Poland are in PLN.
  const [ac, dc, others] = find(pageText(html),
    /AC do 22 kW (\S+ PLN\/kWh) DC\+ do 400 kW (\S+ PLN\/kWh) Wybrane lokalizacje – inne ceny\*(.*?)(?=AC do 22 kW)/, "Eleport: prices");
  const cheaper = [...others!.matchAll(/\d,\d\d zł\/kWh/g)].map((m) => m[0]);
  if (cheaper.some((p) => pln(p) >= pln(dc!))) throw new Error("Eleport: some stations are more expensive");
  return [tariff({ id: "eleport-app", provider: "eleport", name: "Eleport App", kind: "registered" }, eleportUrl, [{
    base_fee: null,
    energy: [exact(ac!, AC), exact(dc!, { current: "DC" })],
    blocking_fee: { status: "unknown" },
    notes: `The page does not state a price without registration.${cheaper.length ? ` DC is cheaper at ${cheaper.length} locations.` : ""}`,
  }])];
}

const enefitUrl = "https://www.enefit.pl/pl/ladowanie-samochodow-elektrycznych/laduj-sie-z-enefit";

export function parseEnefit(html: string): ParsedTariff[] {
  const text = pageText(html);
  const row = String.raw`(\S+ (?:zł|PLN)) Czas bez opłat po zakończeniu ładowania: do (\d+) min ?\* ?\*Po przekroczeniu tego czasu stawka: (\d+ zł) ?/godzina`;
  const [since, ac, acFree, acFee, slow, slowFree, slowFee, fast, fastFree, fastFee] = find(text, new RegExp(
    String.raw`Ceny regularne od (\d+ \p{L}+ \d{4}) r\. AC ${row} DC <= 100 kW ${row} DC > 100 kW ${row}`, "u"), "Enefit: prices");
  const [percent] = find(text,
    /terminala płatniczego lub płatności ad-hoc pobierane jest .{1,150}Cena za ładowanie tymi metodami będzie powiększona o (\d+)% ?\./, "Enefit: ad hoc surcharge");
  find(text, /(W wybranych lokalizacjach obowiązują specjalne ceny ładowania)/, "Enefit: cheaper stations");
  const SLOW = { current: "DC", power_kw: { up_to: 100 } } as const;
  const FAST = { current: "DC", power_kw: { over: 100 } } as const;
  const version = (factor: number, notes: string) => ({
    valid_from: polishDate(since!),
    base_fee: null,
    energy: [exact(cents(pln(ac!) * factor), { current: "AC" }), exact(cents(pln(slow!) * factor), SLOW), exact(cents(pln(fast!) * factor), FAST)],
    blocking_fee: { status: "applies" as const, rules: [
      { current: "AC" as const, per_minute: perMinute(acFee!), after_minutes: Number(acFree), after_charging: true as const, max: null },
      { ...SLOW, per_minute: perMinute(slowFee!), after_minutes: Number(slowFree), after_charging: true as const, max: null },
      { ...FAST, per_minute: perMinute(fastFee!), after_minutes: Number(fastFree), after_charging: true as const, max: null },
    ] },
    notes: `${notes}Some stations are cheaper. The blocking fee is stated per hour.`,
  });
  return [
    tariff({ id: "enefit-app", provider: "enefit", name: "Enefit Charge Polska", kind: "registered" }, enefitUrl, [version(1, "")]),
    tariff({ id: "enefit-adhoc", provider: "enefit", name: "Ad hoc", kind: "adhoc" }, enefitUrl,
      [version(1 + Number(percent) / 100, `${percent} % on top of the price in the app, rounded. `)]),
  ];
}

const simple = (id: string, name: string, url: string, parse: (html: string) => ParsedTariff[]): Provider => ({
  id, name, url, load: async (fetchText) => parse(await fetchText(url, "pl")),
});

export const kaufland = simple("kaufland", "Kaufland", kauflandUrl, parseKauflandPl);
export const eleport = simple("eleport", "Eleport", eleportUrl, parseEleport);
export const enefit = simple("enefit", "Enefit", enefitUrl, parseEnefit);
