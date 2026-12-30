import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { clock, tariff } from "./british.ts";

const url = "https://evyve.co.uk/pricing/";
const termsUrl = "https://evyve.co.uk/terms-and-conditions/";

export function parseEvyve(html: string, termsHtml: string): ParsedTariff[] {
  const [weekday, end, weekend, start, contactless] = find(pageText(html),
    /evyve app Download our app now All Week (\d+p per kWh) Mon - Fri (\d+pm) All Weekend (\d+p per kWh) Fri (\d+pm) - Sun \(and Bank Holidays\) Contactless All Week (\d+p per kWh) Mon - Sun/,
    "evyve: prices");
  if (end !== start) throw new Error("evyve: weekday and weekend price do not meet");
  const [perMinute, afterStart, afterCharging] = find(pageText(termsHtml),
    /Rapid DC charging: (\d+p) per minute \(£\d+ per hour\), starting at the earlier of \(i\) (\d+) minutes after the Charging Session starts; and \(ii\) (\d+) minutes after the Charging Session ends or the vehicle stops drawing power/,
    "evyve: overstay charges");

  const friday = clock(start!);
  const rule = (amount: string, days: number[], from = "00:00", to = "00:00"): EnergyPrice =>
    ({ price: parseAmount(amount, "GBP"), precision: "exact", current: "DC", time: { from, to, days } });
  const fee = { current: "DC", per_minute: parseAmount(perMinute!, "GBP"), max: null } as const;
  const common = {
    // Which locations have overstay charges is only shown in the app.
    blocking_fee: {
      status: "possible" as const,
      rules: [{ ...fee, after_minutes: Number(afterStart) }, { ...fee, after_minutes: Number(afterCharging), after_charging: true as const }],
    },
    source: { url, method: "scraped" as const },
  };
  return [
    tariff({ id: "evyve-app", provider: "evyve", name: "evyve app", kind: "registered" }, {
      ...common,
      energy: [
        rule(weekday!, [1, 2, 3, 4]), rule(weekday!, [5], "00:00", friday),
        rule(weekend!, [5], friday), rule(weekend!, [6, 7]),
      ],
      notes: "The weekend price also applies on bank holidays. Indicative prices according to the provider.",
    }),
    tariff({ id: "evyve-adhoc", provider: "evyve", name: "Contactless", kind: "adhoc" }, {
      ...common, energy: [{ price: parseAmount(contactless!, "GBP"), precision: "exact", current: "DC" }],
      notes: "Indicative prices according to the provider.",
    }),
  ];
}

export const evyve: Provider = {
  id: "evyve", name: "evyve", url,
  load: async (fetchText) => parseEvyve(await fetchText(url, "en"), await fetchText(termsUrl, "en")),
};
