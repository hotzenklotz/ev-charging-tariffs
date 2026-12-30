import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { assertFullDay, tariff, window } from "./british.ts";

const url = "https://instavolt.co.uk/pricing-terms-and-conditions/";

export function parseInstavolt(html: string): ParsedTariff[] {
  const price = String.raw`(£\d+\.\d+ per kWh)`;
  const time = String.raw`\((\d\d:\d\d – \d\d:\d\d)\)\*`;
  const m = find(pageText(html), new RegExp(
    String.raw`across our network of rapid and ultra-rapid chargers in the UK\..*Customer Type Peak Rate Off-Peak Rate Notes ` +
    String.raw`InstaVolt App and InstaVolt RFID Users ${price} ${time} ${price} ${time} ` +
    String.raw`Off-peak rate applies only when sessions are started during these hours\. ` +
    String.raw`Contactless, Roaming Partners & Fleet Accounts ${price} \(all times\) Not applicable Rate applies 24/7 at all locations\.`), "InstaVolt: price table");
  const [peak, offPeak] = [window(m[1]!), window(m[3]!)];
  assertFullDay([peak, offPeak], "InstaVolt");
  const source = { url, method: "scraped" } as const;
  const rule = { precision: "exact", current: "DC" } as const;
  return [
    tariff({ id: "instavolt-app", provider: "instavolt", name: "InstaVolt App / RFID", kind: "registered" }, {
      energy: [
        { price: parseAmount(m[0]!, "GBP"), ...rule, time: peak },
        { price: parseAmount(m[2]!, "GBP"), ...rule, time: offPeak },
      ],
      source,
      notes: "The start of the session decides whether the off-peak price applies.",
    }),
    tariff({ id: "instavolt-adhoc", provider: "instavolt", name: "Contactless", kind: "adhoc" }, {
      energy: [{ price: parseAmount(m[4]!, "GBP"), ...rule }], source,
    }),
  ];
}

export const instavolt: Provider = {
  id: "instavolt", name: "InstaVolt", url,
  load: async (fetchText) => parseInstavolt(await fetchText(url, "en")),
};
