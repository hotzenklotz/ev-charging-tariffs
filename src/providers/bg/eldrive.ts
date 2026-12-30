import type { ParsedTariff } from "../../schema.ts";
import { find, pageText } from "../../util.ts";
import { eur, exact, provider, tariff } from "./common.ts";

const url = "https://www.eldrive.eu/bg-bg/pricing";
const termsUrl = "https://www.eldrive.eu/bg-bg/terms-conditions";

const VAT = String.raw`\*Цената включва ДДС\.`;

export function parseEldrive(html: string, termsHtml: string): ParsedTariff[] {
  const text = pageText(html);
  const station = (current: "AC" | "DC") => {
    const [from, to, price, per_minute, after] = find(text, new RegExp(
      String.raw`${current} зарядни станции (\d+)-(\d+) kW €(\S+) / kWh €(\S+) / мин такса за престой след (\d+) мин гратисен период ${VAT}`),
    `Eldrive: ${current} price`);
    return {
      energy: exact(price!, { current, power_kw: { at_least: Number(from), up_to: Number(to) } }),
      rule: { current, per_minute: eur(per_minute!), after_minutes: Number(after), after_charging: true as const, max: null },
      after: after!,
    };
  };
  const [ac, dc] = [station("AC"), station("DC")];

  const terms = pageText(termsHtml);
  const [after] = find(terms, /не бъде изключено и премахнато от Зарядната станция в рамките на (\d+) \([^)]+\) минути, считано от прекратяване на зарядната сесия/,
    "Eldrive: start of the idle fee");
  find(terms, /(Таксата за престой не се начислява при използване на всички Зарядни станции)/, "Eldrive: stations with an idle fee");
  if (ac.after !== after || dc.after !== after) throw new Error("Eldrive: price list and terms state different grace periods");
  const blocking_fee = { status: "possible" as const, rules: [ac.rule, dc.rule] };

  const plan = (name: string) => {
    const [amount, acPrice, dcPrice] = find(text, new RegExp(
      String.raw`${name} - €(\S+) на месец AC - €(\S+) / kWh DC - €(\S+) / kWh ${VAT}`), `Eldrive: ${name}`);
    return tariff({ id: name.toLowerCase().replace(" ", "-"), provider: "eldrive", name, kind: "subscription" }, url, {
      base_fee: { amount: eur(amount!), per: "month" },
      energy: [exact(acPrice!, { current: "AC" }), exact(dcPrice!, { current: "DC" })],
      blocking_fee,
      notes: "Only for private customers.",
    });
  };
  find(terms, /(Абонаментните планове могат да се поръчват само от Клиенти - физически лица)/, "Eldrive: who may subscribe");
  return [
    tariff({ id: "eldrive-adhoc", provider: "eldrive", name: "Без абонамент", kind: "adhoc" }, url, { energy: [ac.energy, dc.energy], blocking_fee }),
    plan("Eldrive SMART"), plan("Eldrive PRO"),
  ];
}

export const eldrive = provider("eldrive", "Eldrive", [url, termsUrl], ([html, terms]) => parseEldrive(html!, terms!));
