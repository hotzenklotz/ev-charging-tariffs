import type { ParsedTariff } from "../../schema.ts";
import { find, germanDate, pageText } from "../../util.ts";
import { eur, exact, provider, tariff } from "./common.ts";

const url = "https://www.petrol.si/mobilnost/zasebni-uporabniki/javne-elektricne-polnilnice/cenik-polnjenje";
const plansUrl = "https://www.petrol.si/mobilnost/zasebni-uporabniki/paketi-polnjenja";

export function parsePetrol(html: string, plansHtml: string): ParsedTariff[] {
  const price = String.raw`(\d+,\d+) €/kWh`;
  const fee = String.raw`(\d+,\d+) €/min`;
  // The page also has price lists for Croatia and for the stations of other operators, so the text must follow this heading directly.
  const [slow, fast, ultra, adhocSlow, adhocFast, adhocUltra, slowFree, fastFree, ultraFree, from, to, slowFee, fastFee, ultraFee, since] = find(pageText(html), new RegExp(
    "Cenik storitve polnjenja električnih vozil - Slovenija Polnjenje na priključkih z nazivno močjo do 22 kW " +
    "Polnjenje na priključkih z nazivno močjo od 22,01 kW do 50 kW Polnjenje na priključkih z nazivno močjo nad 50,01 kW " +
    `Registrirani uporabniki in imetniki Petrolovih plačilnih kartic ${price} ${price} ${price} ` +
    `Anonimni uporabniki / Priložnostno polnjenje / E-Plačilni terminal / Spletna aplikacija ${price} ${price} ${price} ` +
    String.raw`Vklop dodatne tarife po preteku časa\* (\d+) min (\d+) min (\d+) min Časovni okvir vklopa dodatne tarife (\d+:\d\d) - (\d+:\d\d) 24/7 24/7 ` +
    `Cena dodatne tarife za vsako naslednjo minuto ${fee} ${fee} ${fee} ` +
    String.raw`\* Datum veljavnosti cenika: od (\d+\. \d+\. \d{4}) dalje do spremembe\. ` +
    String.raw`\* Po preteku časa se poleg prenesene energije zaračunava tudi dodatna tarifa na minute\. \* Vse cene so v EUR in vključujejo DDV\.`),
  "Petrol: price table for Slovenia");

  // The page distinguishes by power only, not by AC and DC.
  const SLOW = { power_kw: { up_to: 22 } } as const;
  const FAST = { power_kw: { over: 22, up_to: 50 } } as const;
  const ULTRA = { power_kw: { over: 50 } } as const;
  const rule = (per: string, free: string) => ({ per_minute: eur(per), after_minutes: Number(free), max: null });
  const blocking_fee = { status: "applies" as const, rules: [
    { ...SLOW, ...rule(slowFee!, slowFree!), time: { from: from!.padStart(5, "0"), to: to!.padStart(5, "0") } },
    { ...FAST, ...rule(fastFee!, fastFree!) },
    { ...ULTRA, ...rule(ultraFee!, ultraFree!) },
  ] };
  const exceptions = "Some locations have other prices, which Petrol lists in a PDF.";
  const valid_from = germanDate(since!);
  const regular = [exact(slow!, SLOW), exact(fast!, FAST), exact(ultra!, ULTRA)];

  const plans = pageText(plansHtml);
  const plan = (size: string) => {
    const [percent, monthly] = find(plans,
      new RegExp(String.raw`ONECHARGE ${size} (\d+) % popusta na redni cenik Primerno za: \S+ km letno Prejmete še: .{1,60}? Naročnina: (\d+,\d+) € / mesec`), `Petrol: OneCharge ${size}`);
    return tariff({
      id: `petrol-onecharge-${size.toLowerCase()}`, provider: "petrol", name: `OneCharge ${size}`, kind: "subscription",
      eligibility: { type: "membership", description: "Holders of a Petrol payment card (Petrol klub, Petrol Pay Loyalty or business card)" },
    }, plansUrl, {
      base_fee: { amount: eur(monthly!), per: "month" },
      // Petrol does not say how it rounds, so no rounding to cents.
      energy: regular.map((e) => ({ ...e, price: Math.round(e.price * (100 - Number(percent)) * 100) / 10_000 })),
      blocking_fee,
      notes: `Calculated: ${percent} % off the energy price for registered users. The discount does not apply to the fee per minute. ${exceptions}`,
    });
  };
  return [
    tariff({ id: "petrol-registered", provider: "petrol", name: "Registrirani uporabniki", kind: "registered" }, url,
      { valid_from, base_fee: null, energy: regular, blocking_fee, notes: `Also applies to holders of Petrol payment cards. ${exceptions}` }),
    tariff({ id: "petrol-adhoc", provider: "petrol", name: "Priložnostno polnjenje", kind: "adhoc" }, url, {
      valid_from, base_fee: null, energy: [exact(adhocSlow!, SLOW), exact(adhocFast!, FAST), exact(adhocUltra!, ULTRA)], blocking_fee,
      notes: `Payment terminal or web app. At the till of the fuel station, packages of 20, 30 or 40 kWh are sold. ${exceptions}`,
    }),
    plan("M"), plan("L"), plan("XL"),
  ];
}

export const petrol = provider("petrol", "Petrol", [url, plansUrl], (html, plans) => parsePetrol(html!, plans!));
