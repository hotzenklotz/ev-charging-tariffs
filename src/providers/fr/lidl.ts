import type { ParsedTariff } from "../../schema.ts";
import { AC, pageText, parseAmount } from "../../util.ts";
import { exact, find, provider, tariff } from "./common.ts";

const url = "https://www.lidl.fr/c/tarifs-bornes/s10027299";
const plusUrl = "https://www.lidl.fr/c/e-mobilite/s10037236";
const DC = { current: "DC" } as const;

export function parseLidl(html: string, plusHtml: string): ParsedTariff[] {
  const [ac, dc] = find(pageText(html),
    /Les prix par kilowattheure sont les suivant : AC : (\d+,\d+€ par kWh) DC : (\d+,\d+€ par kWh)/, "Lidl: prices");

  // The page strikes prices through with combining characters and writes the conditions in mathematical letters.
  const plus = pageText(plusHtml).normalize("NFKD").replace(/\p{M}/gu, "");
  const app = (current: string) => {
    const [regular, price, rest] = find(plus,
      new RegExp(String.raw`Tarifs bornes de recharge ${current} (?:(\d+\.\d+€) )?(\d+\.\d+€) TTC /kWh(.{0,30})`), `Lidl: ${current} price with Lidl Plus`);
    // Without an old price it would be unclear what applies after the offer.
    if (!!regular !== /^\.? Offre a duree limitee/.test(rest!)) throw new Error(`Lidl: unclear whether the ${current} price is an offer`);
    return { regular: regular ?? price!, offer: regular && `${current} ${parseAmount(price!).toFixed(2)} €` };
  };
  const [appAc, appDc] = [app("AC"), app("DC")];
  const offers = [appAc.offer, appDc.offer].filter(Boolean).join(", ");
  const terms = { base_fee: null, blocking_fee: { status: "unknown" as const } };
  return [
    tariff({ id: "lidl-plus", provider: "lidl", name: "Lidl Plus", kind: "registered" }, plusUrl, {
      ...terms, energy: [exact(appAc.regular, AC), exact(appDc.regular, DC)],
      ...(offers ? { notes: `Regular price. Currently reduced as an offer for a limited time without a stated end: ${offers} per kWh.` } : {}),
    }),
    tariff({ id: "lidl-adhoc", provider: "lidl", name: "Sans Lidl Plus", kind: "adhoc" }, url,
      { ...terms, energy: [exact(ac!, AC), exact(dc!, DC)] }),
  ];
}

export const lidl = provider("lidl", "Lidl", [url, plusUrl], parseLidl);
