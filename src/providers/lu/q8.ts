import type { ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount, type Provider } from "../../util.ts";

const url = "https://www.q8.lu/recharge-electrique/q8-electric-tarifs";

export function parseQ8(html: string): ParsedTariff[] {
  // The first price applies in Belgium.
  const m = pageText(html).match(
    /Sur nos \d+ bornes de recharge Q8 electric, vous payez \d+ centimes par kWh \(TVA comprise\) avec votre carte Q8 electric, l’appli Q8 et votre carte bancaire, et (\d+(?:,\d+)?) centimes par kWh \(TVA comprise\) au Luxembourg\./,
  );
  if (!m) throw new Error("Q8: price not found");
  const versions: ParsedTariff["versions"] = [{
    valid_from: null,
    base_fee: null,
    energy: [{ price: parseAmount(`${m[1]} Cent`), precision: "exact" }],
    blocking_fee: { status: "unknown" },
    source: { url, method: "scraped" },
  }];
  return [
    { id: "q8-card", provider: "q8", name: "Q8 electric", kind: "registered", versions },
    { id: "q8-adhoc", provider: "q8", name: "Carte bancaire", kind: "adhoc", versions },
  ];
}

export const q8: Provider = {
  id: "q8", name: "Q8 electric", url,
  load: async (fetchText) => parseQ8(await fetchText(url, "fr")),
};
