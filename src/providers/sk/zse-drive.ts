import type { FeeRule, ParsedTariff } from "../../schema.ts";
import { cents, find, germanDate, NeedsReview, pageText, type Provider } from "../../util.ts";
import { eur, exact, tariff } from "./common.ts";

const url = "https://zsedrive.sk/";
// ZSE Drive only publishes its prices as PDF. motor.sk copies them and names the price list they come from.
const motorUrl = "https://motor.sk/nabijacie-stanice/";

const AC = { current: "AC" } as const;
const DC = { current: "DC", power_kw: { below: 100 } } as const;
const ULTRA = { current: "DC", power_kw: { at_least: 100 } } as const;

/** `officialHtml` is only used to see which price list applies. */
export function parseZseDrive(motorHtml: string, officialHtml: string, today: string): ParsedTariff[] {
  const lists = [...pageText(officialHtml).matchAll(/Cenník služby ZSE Drive od (\d\d\.\d\d\.\d{4})/g)].map((m) => germanDate(m[1]!));
  const current = lists.filter((d) => d <= today).sort().at(-1);
  if (!current) throw new Error("ZSE Drive: current price list not found");

  const N = String.raw`(\d+,\d\d)`;
  const [date, guestAc, guestDc, guestUltra, ecoAc, ecoDc, ecoUltra, acFree, dcFree, ultraFree, perHour] = find(pageText(motorHtml), new RegExp(
    String.raw`Prevádzkovateľ: ZSE Energetické služby, s\.r\.o\. .{0,300}?Cenník platný od (\d+\. \d+\. \d{4}) \(s DPH\): ` +
    `bez programu \\(GUEST\\) AC ${N} €, DC ${N} €, Ultra nad 100 kW ${N} €/kWh\\. ` +
    `Po registrácii v bezplatnom programe ECO AC ${N} €, DC ${N} €, Ultra ${N} €/kWh\\. .{0,200}?` +
    String.raw`Po uplynutí zahrnutého času \(AC (\d+) min, DC (\d+) min, Ultra (\d+) min\) sa platí parkovné (\d+) € za každú začatú hodinu\.`),
  "ZSE Drive: prices on motor.sk");
  const valid_from = germanDate(date!.replaceAll(" ", ""));
  if (valid_from !== current) throw new NeedsReview(`ZSE Drive: motor.sk has the price list of ${valid_from}, but the one of ${current} applies`);

  const fee = (rule: Pick<FeeRule, "current" | "power_kw">, free: string): FeeRule =>
    ({ ...rule, per_minute: cents(eur(perHour!) / 60), after_minutes: Number(free), max: null });
  const terms = (ac: string, dc: string, ultra: string) => ({
    valid_from,
    base_fee: null,
    energy: [exact(ac, AC), exact(dc, DC), exact(ultra, ULTRA)],
    blocking_fee: { status: "applies" as const, rules: [fee(AC, acFree!), fee(DC, dcFree!), fee(ULTRA, ultraFree!)] },
    notes: `The blocking fee is ${perHour} € for every hour or part of it. Stations marked "DriveX" cost more, the source does not state their price.`,
  });
  return [
    tariff({ id: "zse-drive-eco", provider: "zse-drive", name: "ECO", kind: "registered" }, motorUrl, terms(ecoAc!, ecoDc!, ecoUltra!), "third_party"),
    tariff({ id: "zse-drive-guest", provider: "zse-drive", name: "GUEST", kind: "adhoc" }, motorUrl, terms(guestAc!, guestDc!, guestUltra!), "third_party"),
  ];
}

export const zseDrive: Provider = {
  id: "zse-drive", name: "ZSE Drive", url,
  load: async (fetchText, today) => {
    const [motor, official] = await Promise.all([fetchText(motorUrl, "sk"), fetchText(url, "sk")]);
    return parseZseDrive(motor, official, today);
  },
};
