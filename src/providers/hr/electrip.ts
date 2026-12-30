import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, type Provider } from "../../util.ts";
import { exact, tariff } from "./common.ts";

const url = "https://electripglobal.com/hr/za-vozace";

export function parseElectrip(html: string): ParsedTariff[] {
  const text = pageText(html);
  const price = String.raw`(\d,\d\d) €/kWh`;
  const plan = (name: string) => `${name} AC: ${price} DC: ${price} HPC: ${price}`;
  const prices = find(text, new RegExp(String.raw`${plan("Registrirani korisnici")} ${plan("Gosti / POS")} \*U cijenu je uključen PDV`), "Electrip: prices");
  // The page presents its chargers as 400 kW (ultra fast), 60 kW (DC) and 22 kW (AC).
  const [fast] = find(text, /DC punjač snage (\d+) kW/, "Electrip: power of the DC chargers").map(Number);
  const terms = ([ac, dc, hpc]: string[]) => ({
    base_fee: null,
    energy: [
      exact(ac!, { current: "AC" }),
      exact(dc!, { current: "DC", power_kw: { up_to: fast! } }),
      exact(hpc!, { current: "DC", power_kw: { over: fast! } }),
    ],
    blocking_fee: { status: "unknown" as const },
    notes: `The page does not define HPC, its DC chargers have ${fast} kW.`,
  });
  return [
    tariff({ id: "electrip-registered", provider: "electrip", name: "Registrirani korisnici", kind: "registered" }, url, terms(prices.slice(0, 3))),
    tariff({ id: "electrip-adhoc", provider: "electrip", name: "Gosti / POS", kind: "adhoc" }, url, terms(prices.slice(3))),
  ];
}

export const electrip: Provider = {
  id: "electrip", name: "Electrip", url,
  load: async (fetchText) => parseElectrip(await fetchText(url, "hr")),
};
