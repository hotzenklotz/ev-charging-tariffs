import type { ParsedTariff } from "../../schema.ts";
import { find, germanDate, pageText } from "../../util.ts";
import { exact, simple, tariff } from "./common.ts";

const url = "https://ejoin.eu/cennik";

export function parseEjoin(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(Všetky ceny sú vrátane DPH)/, "ejoin: VAT statement");
  const [ac, dc] = find(text, new RegExp(
    String.raw`Nabíjacia sieť ejoin GO 1 AC nabíjanie DC nabíjanie Mesačný poplatok Vydanie nabíjacej karty Poplatok za parkovanie Partnerské nabíjacie stanice ` +
    String.raw`Ceny pre registrovaných (\d+,\d+) € / kWh (\d+,\d+) € / kWh 0 € \d+ € Cena za parkovanie sa líši podľa miesta\* Podľa platnej tarify`), "ejoin: prices");
  const [since] = find(text, /Tento Cenník je vydaný dňa \S+ a uplatňuje sa od (\d+\.\d+\.\d{4})\./, "ejoin: effective date");
  return [tariff({ id: "ejoin-registered", provider: "ejoin", name: "ejoin GO", kind: "registered" }, url, {
    valid_from: germanDate(since!),
    base_fee: null,
    energy: [exact(ac!, { current: "AC" }), exact(dc!, { current: "DC" })],
    blocking_fee: { status: "unknown" },
    notes: "Partner stations may have other prices. Some locations charge a parking fee, which is only shown in the app.",
  })];
}

export const ejoin = simple("ejoin", "ejoin GO", url, parseEjoin);
