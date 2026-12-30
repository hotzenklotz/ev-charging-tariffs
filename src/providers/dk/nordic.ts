import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { AC, pageText, parseAmount, type Provider } from "../../util.ts";

/** Norwegian charging networks with stations in Denmark */

const adhoc = (provider: string, url: string, energy: [string, Pick<EnergyPrice, "current" | "power_kw">][], notes: string): ParsedTariff[] => [{
  id: `${provider}-adhoc`, provider, name: "Ad hoc", kind: "adhoc",
  versions: [{
    valid_from: null, base_fee: null,
    energy: energy.map(([price, rule]) => ({ price: parseAmount(price, "DKK"), precision: "exact", ...rule })),
    blocking_fee: { status: "unknown" },
    source: { url, method: "scraped" },
    notes,
  }],
}];

const rechargeUrl = "https://rechargeinfra.com/dk/priser/";

export function parseRecharge(html: string): ParsedTariff[] {
  const m = pageText(html).match(
    /Normallader \(op til 22 kW\) (\d+,\d+ DKK\/kWh) Hurtiglader \(op til 50 kW\) (\d+,\d+ DKK\/kWh) Lynlader \(op til 400 kW\) (\d+,\d+ DKK\/kWh)/,
  );
  if (!m) throw new Error("Recharge: prices not found");
  return adhoc("recharge", rechargeUrl, [
    [m[1]!, AC],
    [m[2]!, { current: "DC", power_kw: { up_to: 50 } }],
    [m[3]!, { current: "DC", power_kw: { over: 50 } }],
  ], "The price depends on how the session is started. According to the page the app is cheaper, but it does not say by how much.");
}

export const recharge: Provider = {
  id: "recharge", name: "Recharge", url: rechargeUrl,
  load: async (fetchText) => parseRecharge(await fetchText(rechargeUrl, "da")),
};

const evinyUrl = "https://www.eviny.dk/";

export function parseEviny(html: string): ParsedTariff[] {
  const m = pageText(html).match(/Priser på Evinys ladestationer i Danmark: Lynladning: (\d+,\d+ kr\/kWh) Normalladning: (\d+,\d+ kr\/kWh)/);
  if (!m) throw new Error("Eviny: prices not found");
  return adhoc("eviny", evinyUrl, [[m[2]!, AC], [m[1]!, { current: "DC" }]], "The Bilkraft app shows the current price per station.");
}

export const eviny: Provider = {
  id: "eviny", name: "Eviny", url: evinyUrl,
  load: async (fetchText) => parseEviny(await fetchText(evinyUrl, "da")),
};
