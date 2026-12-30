import type { ParsedTariff } from "../../schema.ts";
import { pageText, type Provider } from "../../util.ts";
import { czk, find, tariff } from "./common.ts";

const url = "https://emobilita.innogy.cz/";

export function parseInnogy(html: string): ParsedTariff[] {
  const [price] = find(pageText(html), /Cena za kWh na innogy stanicích Jednorázově od (\S+) Kč\/KWh \(s DPH\), po registraci sleva/, "innogy: price");
  return [tariff({ id: "innogy-adhoc", provider: "innogy", name: "Jednorázově", kind: "adhoc" }, url, {
    base_fee: null, energy: [{ price: czk(price!), precision: "from" }], blocking_fee: { status: "unknown" },
    notes: "Registered customers get a discount. The full price list is only available as a PDF.",
  })];
}

export const innogy: Provider = {
  id: "innogy", name: "innogy", url,
  load: async (fetchText) => parseInnogy(await fetchText(url, "cs")),
};
