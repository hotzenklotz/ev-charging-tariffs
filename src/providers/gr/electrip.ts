import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { tariff } from "./common.ts";

const url = "https://electripglobal.com/el/driver";

export function parseElectrip(html: string): ParsedTariff[] {
  const text = pageText(html);
  const price = String.raw`(\d,\d\d €/kWh)`;
  const plan = (name: string) => `${name} AC: ${price} DC: ${price} HPC: ${price} HPC \\(Σ\\.Ε\\.Α, Λιμάνια\\): ${price}`;
  const prices = find(text, new RegExp(
    `Τιμές φόρτισης ηλεκτρικού αυτοκινήτου στην Ελλάδα .{0,200}${plan("Εγγεγραμμένος Χρήστης")} ${plan("Επισκέπτης")} \\*Οι τιμές περιλαμβάνουν ΦΠΑ\\.`),
    "Electrip: prices").map((p) => parseAmount(p));
  // The page presents its chargers as 400 kW (ultra fast), 60 kW (fast) and 22 kW.
  const [fast] = find(text, /(\d+) kW ισχύος – γρήγορη φόρτιση/, "Electrip: power of the fast chargers").map(Number);
  find(text, /(συνεπάγεται χρέωση υπέρβασης χρόνου παραμονής)/, "Electrip: blocking fee");

  const terms = ([ac, dc, hpc, motorway]: number[]) => ({
    energy: [
      { price: ac!, precision: "exact" as const, current: "AC" as const },
      { price: dc!, precision: "exact" as const, current: "DC" as const, power_kw: { up_to: fast! } },
      { price: hpc!, price_max: motorway!, precision: "range" as const, current: "DC" as const, power_kw: { over: fast! } },
    ],
    notes: `The higher HPC price applies at motorway service areas and ports. The page does not define HPC, its fast chargers have ${fast} kW. ` +
      "There is a fee for staying connected after charging, its amount is only shown in the app.",
  });
  return [
    tariff({ id: "electrip-registered", provider: "electrip", name: "Εγγεγραμμένος Χρήστης", kind: "registered" }, url, terms(prices.slice(0, 4))),
    tariff({ id: "electrip-adhoc", provider: "electrip", name: "Επισκέπτης", kind: "adhoc" }, url, terms(prices.slice(4))),
  ];
}

export const electrip: Provider = {
  id: "electrip", name: "Electrip", url,
  load: async (fetchText) => parseElectrip(await fetchText(url, "el")),
};
