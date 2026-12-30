import type { ParsedTariff } from "../../schema.ts";
import { AC, cents, find, parseAmount } from "../../util.ts";
import { consumerText, DC, from, KWH, price, simple, tariff } from "./common.ts";

/** Charging networks with prices on their own website */

const inchargeUrl = "https://incharge.vattenfall.se/ladda-pa-vagen/laddpriser";

export function parseVattenfall(html: string): ParsedTariff[] {
  const [ac, dc] = find(consumerText(html),
    /På stationer som ägs av InCharge ligger priserna vanligtvis inom följande intervall: AC-laddning: cirka (\S+ kr\/kWh) DC-snabbladdning: cirka (\S+ kr\/kWh)/,
    "Vattenfall: prices");
  return [tariff("vattenfall", "incharge", "Vattenfall InCharge", "adhoc", inchargeUrl, {
    energy: [price(ac!, { current: "AC" }), price(dc!, DC)],
    notes: "Usual range at the stations owned by InCharge, approximate according to the page. The same with the app, the charge card or payment by QR code. " +
      "Stations of partners in the network set their own prices.",
  })];
}

const rechargeUrl = "https://rechargeinfra.com/se/priser/";

export function parseRecharge(html: string): ParsedTariff[] {
  const move = String.raw`${KWH} med Recharge Move abonnemanget ${KWH} med ett abonnemang på (\d+ kr) per månad\.`;
  const [ac, fast, fastMove, fee, ultra, ultraMove, ultraFee] = find(consumerText(html), new RegExp(
    String.raw`Normalladdare \(upp till 22 kW\) ${KWH} Snabbladdare \(upp till 150 kW\) ${move} Supersnabbladdare \(upp till 400 kW\) ${move}`,
  ), "Recharge: prices");
  if (fee !== ultraFee) throw new Error("Recharge: two different base fees");
  const [upTo150, over150] = [{ ...DC, power_kw: { up_to: 150 } }, { ...DC, power_kw: { over: 150 } }];
  return [
    tariff("recharge", "adhoc", "Drop-in / Recharge Flow", "adhoc", rechargeUrl, {
      energy: [price(ac!, AC), price(fast!, upTo150), price(ultra!, over150)],
      notes: "According to the page the price depends on how the session is started.",
    }),
    tariff("recharge", "move", "Recharge Move", "subscription", rechargeUrl, {
      base_fee: parseAmount(fee!, "SEK"),
      energy: [price(fastMove!, upTo150), price(ultraMove!, over150)],
      notes: "The page states no subscription price for AC.",
    }),
  ];
}

const merUrl = "https://se.mer.eco/laddstationer/priser/";

export function parseMer(html: string): ParsedTariff[] {
  const text = consumerText(html);
  const h = String.raw`(\d\d)-(\d\d)`;
  const [nightFrom, nightTo, night, lowFrom, lowTo, low2From, low2To, low, highFrom, highTo, high2From, high2To, high] = find(text, new RegExp(
    String.raw`Prisnivåer för Snabbladdning Natt Våra lägsta priser Kl: ${h} Från ${KWH} ` +
    String.raw`Låglast Låga priser mitt på dagen Kl: ${h} & ${h} Från ${KWH} ` +
    String.raw`Höglast Ordinarie pris vid högst efterfrågan Kl: ${h} & ${h} Från ${KWH}`), "Mer: prices");
  const window = (start: string, end: string) => ({ ...DC, time: { from: `${start}:00`, to: `${end}:00` } });
  const energy = [
    from(night!, window(nightFrom!, nightTo!)),
    from(low!, window(lowFrom!, lowTo!)), from(low!, window(low2From!, low2To!)),
    from(high!, window(highFrom!, highTo!)), from(high!, window(high2From!, high2To!)),
  ];
  const [percent, fee] = find(text, /laddabonnemanget Mer Energy .{0,150}? (\d+) % rabatt på ordinarie priser (\d+ kr)\/månad/, "Mer: Mer Energy");
  return [
    tariff("mer", "flexible", "Mer Flexible", "registered", merUrl, {
      energy,
      notes: "The price depends on the station and the time. Payment without an account has a fixed price all day, the page does not state it. AC prices are only shown in the app.",
    }),
    tariff("mer", "energy", "Mer Energy", "subscription", merUrl, {
      base_fee: parseAmount(fee!, "SEK"),
      energy: energy.map((e) => ({ ...e, price: cents(e.price * (1 - Number(percent) / 100)) })),
      notes: `${percent} % off the "from" prices of Mer Flexible, rounded.`,
    }),
  ];
}

const evinyUrl = "https://www.eviny.se/";

export function parseEviny(html: string): ParsedTariff[] {
  const [dc, ac] = find(consumerText(html), new RegExp(
    `Priser på Evinys laddstationer i Sverige: Snabbladdning: ${KWH} Normalladdning: ${KWH}`), "Eviny: prices");
  return [tariff("eviny", "adhoc", "Ad hoc", "adhoc", evinyUrl, {
    energy: [price(ac!, AC), price(dc!, DC)], notes: "The Bilkraft app shows the current price per station.",
  })];
}

export const vattenfall = simple("vattenfall", "Vattenfall InCharge", inchargeUrl, parseVattenfall);
export const recharge = simple("recharge", "Recharge", rechargeUrl, parseRecharge);
export const mer = simple("mer", "Mer", merUrl, parseMer);
export const eviny = simple("eviny", "Eviny", evinyUrl, parseEviny);
