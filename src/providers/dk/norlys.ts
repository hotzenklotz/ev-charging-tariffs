import type { ParsedTariff } from "../../schema.ts";
import { cents, pageText, parseAmount, type Provider } from "../../util.ts";
import { loadFdmAdhoc } from "./fdm.ts";

const pricesUrl = "https://norlys.dk/opladning/paa-farten/";
const plansUrl = "https://norlys.dk/opladning/oplad-ude/";

export function parseNorlys(pricesHtml: string, plansHtml: string): ParsedTariff[] {
  const m = pageText(pricesHtml).match(
    /Normalladning \(AC\): fra (\d+,\d+ kr\.\/kWh)\* Hurtig- og lynladning \(DC\): fra (\d+,\d+ kr\.\/kWh)\*.*\*Bemærk, at priserne på udvalgte Norlys-ladestandere kan variere/,
  );
  if (!m) throw new Error("Norlys: prices not found");
  const [ac, dc] = [parseAmount(m[1]!, "DKK"), parseAmount(m[2]!, "DKK")];
  const text = pageText(plansHtml);
  if (!text.includes("***Rabatten gælder på Norlys’ egne offentlige ladestandere")) throw new Error("Norlys: scope of the discount not found");

  // The product cards are rendered from data in the page.
  const cards = plansHtml.replaceAll("&quot;", '"').replaceAll("\\u00E5", "å").split('"displayName":"').slice(1);
  const discount = (name: string) => {
    const found = cards.filter((c) => c.startsWith(`${name}"`)).map((c) => c.match(/"productCardSubheading":"(\d+)% rabat på farten\*"/)?.[1]);
    if (!found[0] || new Set(found).size !== 1) throw new Error(`Norlys: discount of "${name}" not found unambiguously`);
    return Number(found[0]);
  };
  const tariff = (id: string, name: string, percent: number, fee: number | null, notes?: string): ParsedTariff => ({
    id, provider: "norlys", name, kind: fee ? "subscription" : "registered",
    versions: [{
      valid_from: null,
      base_fee: fee ? { amount: fee, per: "month" } : null,
      energy: [
        { price: cents(ac * (1 - percent / 100)), precision: "from", current: "AC" },
        { price: cents(dc * (1 - percent / 100)), precision: "from", current: "DC" },
      ],
      blocking_fee: { status: "unknown" },
      source: { url: fee ? plansUrl : pricesUrl, method: "scraped" },
      ...(notes ? { notes } : {}),
    }],
  });
  const plan = (id: string, name: string) => {
    const fee = text.match(new RegExp(`${name} koster (\\d+(?:,\\d+)? kr\\.)/md\\.`));
    if (!fee) throw new Error(`Norlys: base fee of "${name}" not found`);
    const percent = discount(name);
    return tariff(id, name, percent, parseAmount(fee[1]!, "DKK"),
      `${percent} % off the "from" prices of ${pricesUrl}, rounded. An energy surcharge may apply when electricity is expensive.`);
  };
  return [
    tariff("norlys-app", "Norlys Opladning", 0, null),
    plan("norlys-basis", "Oplad Ude Basis"),
    plan("norlys-plus", "Oplad Ude Plus"),
  ];
}

export const norlys: Provider = {
  id: "norlys", name: "Norlys", url: pricesUrl,
  load: async (fetchText, today) => [
    ...parseNorlys(await fetchText(pricesUrl, "da"), await fetchText(plansUrl, "da")),
    await loadFdmAdhoc(fetchText, today, "norlys", "Norlys"),
  ],
};
