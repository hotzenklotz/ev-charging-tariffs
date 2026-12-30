import type { ParsedTariff } from "../../schema.ts";
import { AC, pageText, parseAmount, type Provider } from "../../util.ts";

const url = "https://www.lidl.lu/c/bornes-de-recharge/s10023344";

export function parseLidl(html: string): ParsedTariff[] {
  const text = pageText(html);
  const aid = text.match(/\* La contribution étatique de \d+,\d+ €\/kWh TVA comprise est appliquée aux tarifs Lidl Plus\./);

  const tariff = (id: string, name: string, kind: ParsedTariff["kind"]): ParsedTariff => {
    const m = text.match(new RegExp(`Tarif via ${name.replace(".", "\\.")} ?: AC: (\\d+,\\d+€/kWh) & DC: (\\d+,\\d+€/kWh)(\\*?)`));
    if (!m) throw new Error(`Lidl: prices via ${name} not found`);
    // An unknown footnote could restrict the price.
    if (m[3] && !aid) throw new Error("Lidl: footnote not found");
    return {
      id, provider: "lidl", name, kind,
      versions: [{
        valid_from: null,
        base_fee: null,
        energy: [
          { price: parseAmount(m[1]!), precision: "exact", ...AC },
          { price: parseAmount(m[2]!), precision: "exact", current: "DC" },
        ],
        blocking_fee: { status: "unknown" },
        source: { url, method: "scraped" },
        ...(m[3] ? { notes: "According to Lidl, the state contribution is already applied. Temporary promotions are not included." } : {}),
      }],
    };
  };
  return [tariff("lidl-plus", "Lidl Plus", "registered"), tariff("lidl-adhoc", "Lidl.lu", "adhoc")];
}

export const lidl: Provider = {
  id: "lidl", name: "Lidl", url,
  load: async (fetchText) => parseLidl(await fetchText(url, "fr")),
};
