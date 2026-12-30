import type { ParsedTariff } from "../../schema.ts";
import { pageText, type Provider } from "../../util.ts";
import { exact, find, perMinute, pln, polishDate, tariff } from "./common.ts";

const url = "https://budimexmobility.pl/stacje-ladowania/";
/** Announcement with the prices per power class, the price page only shows ranges. */
const nightUrl = "https://budimexmobility.pl/noca-ladujesz-taniej/";

export function parseBudimex(html: string, nightHtml: string): ParsedTariff[] {
  const [acMin, acMax, dcMin, dcMax, acFree, acFee, freeFrom, freeTo, dcFree, dcFee] = find(pageText(html), new RegExp(
    String.raw`Bez abonamentu AC od (\S+ zł/kWh) do (\S+ zł/kWh) DC od (\S+ zł/kWh) do (\S+ zł/kWh) ` +
    String.raw`Postój AC bezpłatnie < (\d+) min \| \d+ min < (\S+ zł)/h brutto \| (\d+:00)-(\d+:00) bezpłatnie ` +
    String.raw`DC bezpłatnie < (\d+) min \| \d+ min < opłata (\S+ zł)/h brutto`), "Budimex: price ranges");

  const night = pageText(nightHtml);
  const pair = String.raw`(\S+ zł/kWh) (\S+ zł/kWh)`;
  const [ac, acNight, slow, slowNight, medium, mediumNight, fast, fastNight] = find(night, new RegExp(
    String.raw`Rodzaj ładowania Cena standardowa Cena nocna AC 22/44 kW ${pair} DC poniżej 60 kW ${pair} DC 61–150 kW ${pair} ` +
    String.raw`DC powyżej 150 kW ${pair} \* Wszystkie ceny są cenami brutto`), "Budimex: prices per power class");
  const [since] = find(night, /Od (\d+ \p{L}+ \d{4}) r\. w Budimex Mobility obowiązuje nowa taryfa nocna/u, "Budimex: effective date");
  const [from, to] = find(night, /W godzinach (\d+:00)–(\d+:00) w dni powszednie ceny ładowania są niższe/, "Budimex: night hours");
  // The announcement is never updated, so it only counts as long as it matches the price page.
  if (pln(ac!) !== pln(acMax!) || pln(fast!) !== pln(dcMax!)) throw new Error("Budimex: announced prices no longer match the price page");

  const hour = (h: string) => h.padStart(5, "0");
  const time = { from: hour(from!), to: hour(to!), days: [1, 2, 3, 4, 5] };
  const both = (day: string, cheap: string, rule: Parameters<typeof exact>[1]) => [exact(day, rule), exact(cheap, { ...rule, time })];
  return [tariff({ id: "budimex-standard", provider: "budimex", name: "Bez abonamentu", kind: "registered" }, nightUrl, [{
    valid_from: polishDate(since!),
    base_fee: null,
    energy: [
      ...both(ac!, acNight!, { current: "AC" }),
      ...both(slow!, slowNight!, { current: "DC", power_kw: { up_to: 60 } }),
      ...both(medium!, mediumNight!, { current: "DC", power_kw: { over: 60, up_to: 150 } }),
      ...both(fast!, fastNight!, { current: "DC", power_kw: { over: 150 } }),
    ],
    blocking_fee: { status: "applies", rules: [
      { current: "AC", per_minute: perMinute(acFee!), after_minutes: Number(acFree), max: null, time: { from: hour(freeTo!), to: hour(freeFrom!) } },
      { current: "DC", per_minute: perMinute(dcFee!), after_minutes: Number(dcFree), max: null },
    ] },
    notes: `Some stations are cheaper, from ${acMin} (AC) and ${dcMin} (DC). Blocking fee stated as ${acFee} per hour.`,
  }])];
}

export const budimex: Provider = {
  id: "budimex", name: "Budimex Mobility", url,
  load: async (fetchText) => {
    const [html, night] = await Promise.all([fetchText(url, "pl"), fetchText(nightUrl, "pl")]);
    return parseBudimex(html, night);
  },
};
