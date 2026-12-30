import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { assertFullDay, tariff, window } from "./british.ts";

const url = "https://char.gy/pricing";
const WEEKDAYS = [1, 2, 3, 4, 5];

export function parseChargy(html: string): ParsedTariff[] {
  const hours = String.raw`(\d+[ap]m–\d+[ap]m)`;
  const m = find(pageText(html), new RegExp(
    String.raw`Our charging tariffs: Weekday Night Saver \(${hours}\): (\d+p/kWh) Weekday day and evening \(${hours} and ${hours}\): (\d+p/kWh) ` +
    String.raw`(?:New w|W)eekday peak rate \(${hours}\): (\d+p/kWh) Weekends \(all day, Saturday and Sunday\): (\d+p/kWh) To find out more`), "char.gy: prices");
  const weekday = ([[0, 1], [2, 4], [3, 4], [5, 6]] as const).map(([time, price]) =>
    ({ price: parseAmount(m[price]!, "GBP"), time: window(m[time]!, WEEKDAYS) }));
  assertFullDay(weekday.map((r) => r.time), "char.gy");
  return [tariff({ id: "chargy-adhoc", provider: "chargy", name: "Pay as you go", kind: "adhoc" }, {
    energy: [...weekday, { price: parseAmount(m[7]!, "GBP"), time: { from: "00:00", to: "00:00", days: [6, 7] } }]
      .map(({ price, time }) => ({ price, precision: "exact", current: "AC", time })),
    source: { url, method: "scraped" },
    notes: "Prices vary by location. Charging pauses during the weekday peak unless the driver overrides this.",
  })];
}

export const chargy: Provider = {
  id: "chargy", name: "char.gy", url,
  load: async (fetchText) => parseChargy(await fetchText(url, "en")),
};
