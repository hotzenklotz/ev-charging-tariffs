import type { BlockingFee, ParsedTariff } from "../../schema.ts";
import { cents, find, pageText, parseAmount, type Provider } from "../../util.ts";
import { englishDate, outside, tariff, window } from "./irish.ts";

const url = "https://brite.ie/pricing";

/** "72c", "5.5c" */
const cent = (text: string) => parseAmount(text.replace(/c$/, " Cent"));

export function parseBrite(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [since] = find(text, /Rates effective (\d+ \p{L}+ \d{4}) · All prices include VAT/u, "Brite: effective date and VAT");
  const [member, dayHours, fee, payg, paygHours, night, nightHours] = find(text, new RegExp(
    String.raw`(\d+c) per kWh · members, every site (\d+am to midnight) · (€\d+\.\d+) a month ` +
    String.raw`(\d+c) per kWh · pay as you go, every site (\d+am to midnight) (\d+c) per kWh · every night, every site (midnight to \d+am)`), "Brite: DC prices");
  const [day, offPeak] = [window(dayHours!), window(nightHours!)];
  if (dayHours !== paygHours || day.from !== offPeak.to || day.to !== offPeak.from) throw new Error("Brite: day and night do not cover the day");
  const [refund] = find(text, /refunds (\d+c) per kWh on day-rate DC charges/, "Brite: member refund");
  if (cents(cent(payg!) - cent(refund!)) !== cent(member!)) throw new Error("Brite: contradictory member price");
  const [ac] = find(text, /Sandy Road AC charging: (\d+c) per kWh, any time/, "Brite: AC price");
  const [from, to, free, parking] = find(text,
    /AC parking fee, (\d+am) to (\d+pm): the first (\d+) hours connected are free, then €\d+\.\d+ per hour \((\d+\.\d+c) per minute\)/, "Brite: AC parking fee");
  const [minutes, extra] = find(text,
    /Rapid chargers: sessions over (\d+) minutes cost an extra (\d+c) per minute, plus electricity\. No overstay fee on AC/, "Brite: overstay fee");

  const blocking_fee: BlockingFee = { status: "applies", rules: [
    { current: "DC", per_minute: cent(extra!), after_minutes: Number(minutes), max: null },
    { current: "AC", per_minute: cent(parking!), after_minutes: Number(free) * 60, max: null, time: window(`${from} to ${to}`) },
  ] };
  const terms = (price: string, notes: string) => ({
    valid_from: englishDate(since!),
    energy: [
      { price: cent(price), precision: "exact" as const, current: "DC" as const, time: outside(offPeak) },
      { price: cent(night!), precision: "exact" as const, current: "DC" as const, time: offPeak },
      {
        price: cent(ac!), precision: "exact" as const, current: "AC" as const,
        location: { id: "brite-ultra-sandy-road", name: "Brite Ultra Sandy Road" },
      },
    ],
    blocking_fee, source: { url, method: "scraped" as const },
    notes: `${notes} The AC bays only start with the Charge Assist app. The blocking fee for AC is a parking fee.`,
  });
  return [
    tariff({ id: "brite-adhoc", provider: "brite", name: "Pay as you go", kind: "adhoc" }, terms(payg!, "All sites are in Galway.")),
    tariff({ id: "brite-member", provider: "brite", name: "Brite Membership", kind: "subscription" }, {
      ...terms(member!, `All sites are in Galway. Members pay the normal price and get ${refund} per kWh back the following month for DC charging by day.`),
      base_fee: { amount: parseAmount(fee!), per: "month" },
    }),
  ];
}

export const brite: Provider = {
  id: "brite", name: "Brite", url,
  load: async (fetchText) => parseBrite(await fetchText(url, "en")),
};
