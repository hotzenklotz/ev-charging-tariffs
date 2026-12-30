import type { ParsedTariff } from "../../schema.ts";
import { AC, pageText } from "../../util.ts";
import { DC, EURO, exact, find, idleFee, provider, tariff } from "./common.ts";

const url = "https://eniplenitude.com/mobilita-elettrica/tariffe-ricarica-auto-elettrica";

const BELOW_75 = { ...DC, power_kw: { below: 75 } };
const FROM_75 = { ...DC, power_kw: { at_least: 75 } };

export function parsePlenitude(html: string): ParsedTariff[] {
  const text = pageText(html);
  const price = (name: string, power: string) => find(text, new RegExp(
    String.raw`PAY PER USE ${name} ${EURO}/kWh\* \*Tariffa variabile in base alla stazione In Italia Ricarica in corrente ${power} 60 minuti di sosta gratuita dopo la ricarica`,
  ), `Plenitude: price ${name}`)[0]!;
  const [ac, fast, ultra] = find(text, new RegExp(
    "Dal termine della ricarica avrai a disposizione 60 minuti di sosta gratuita .{0,200}?extra-sosta ?: " +
    String.raw`sulle colonnine Quick \(AC fino a 22kW\) pari a ${EURO}/min \(la tariffa non si applica nella fascia 23-7\), ` +
    String.raw`sulle colonnine Fast \(DC fino a 75kW\) pari a ${EURO}/min \(H24\) e ` +
    String.raw`sulle colonnine Fast\+ e Ultrafast \(DC oltre 75kW\) pari (?:a )?${EURO}/min \(H24\)`,
  ), "Plenitude: idle fee");
  return [tariff({ id: "plenitude-pay-per-use", provider: "plenitude", name: "Pay Per Use", kind: "registered" }, url, {
    base_fee: null,
    energy: [
      exact(price("Quick", String.raw`alternata \(AC\) fino a 22kW`), AC),
      exact(price("Fast", String.raw`continua \(DC\) fino a 75kW`), BELOW_75),
      exact(price(String.raw`Fast\+ / Ultra Fast`, String.raw`continua \(DC\) maggiore o uguale a 75kW`), FROM_75),
    ],
    blocking_fee: {
      status: "applies",
      rules: [idleFee(ac!, { ...AC, time: { from: "07:00", to: "23:00" } }), idleFee(fast!, BELOW_75), idleFee(ultra!, FROM_75)],
    },
    notes: "Some stations have a different price, depending on the agreement with the site. " +
      "AC sockets of DC stations have the price and idle fee of the station. The page does not mention VAT.",
  })];
}

export const plenitude = provider("plenitude", "Plenitude On The Road", [url], parsePlenitude);
