import type { ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount, type Provider } from "../../util.ts";

const url = "https://www.lidl.nl/c/laadpalen/s10015078";

export function parseLidl(html: string): ParsedTariff[] {
  const text = pageText(html);
  const tariff = (id: string, name: string, kind: ParsedTariff["kind"]): ParsedTariff => {
    // Listed as "€ 0.49 €/kWh (AC)", twice for payment on the website and with other charge cards
    const found = [...text.matchAll(new RegExp(
      String.raw`${name}-tarief regulier-laadstation: (€ \d+[.,]\d+) €/kWh \(AC\) ${name}-tarief snel-laadstation: (€ \d+[.,]\d+) €/kWh \(DC\)`, "g"))];
    const [ac, dc] = found[0]?.slice(1) ?? [];
    if (!ac || !dc || found.some((m) => m[1] !== ac || m[2] !== dc)) throw new Error(`Lidl: prices of "${name}" not found unambiguously`);
    return {
      id, provider: "lidl", name, kind,
      versions: [{
        valid_from: null,
        base_fee: null,
        energy: [
          { price: parseAmount(ac), precision: "exact", current: "AC" },
          { price: parseAmount(dc), precision: "exact", current: "DC" },
        ],
        blocking_fee: { status: "unknown" },
        source: { url, method: "scraped" },
      }],
    };
  };
  return [tariff("lidl-plus", "Lidl Plus", "registered"), tariff("lidl-adhoc", "Lidl.nl", "adhoc")];
}

export const lidl: Provider = {
  id: "lidl", name: "Lidl", url,
  load: async (fetchText) => parseLidl(await fetchText(url, "nl")),
};
