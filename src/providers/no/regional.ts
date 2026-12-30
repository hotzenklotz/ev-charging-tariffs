import type { ParsedTariff } from "../../schema.ts";
import { AC, find, pageText, parsePrice } from "../../util.ts";
import { exact, norwegianDate, simple, tariff, type Energy } from "./common.ts";

/** Regional and municipal networks */

const DC = { current: "DC" } as const;

const ishavsveienUrl = "https://www.ishavsveien.no/priser/";

export function parseIshavsveien(html: string, today: string): ParsedTariff[] {
  const [normal, from, fast, rapid] = find(pageText(html),
    /Normallading 22 kW (\d+,\d+ kr) pr kWh (?:fra (\d+\. \p{L}+\.? \d{4}) )?Hurtiglading 50-120 kW (\d+,\d+ kr) pr kWh Lynlading >150 kW (\d+,\d+ kr) pr kWh Lad med app/u,
    "Ishavsveien: prices");
  const energy = [
    exact(fast!, { ...DC, power_kw: { at_least: 50, up_to: 120 } }),
    exact(rapid!, { ...DC, power_kw: { over: 150 } }),
  ];
  const all = { energy: [exact(normal!, AC), ...energy] };
  const valid_from = from ? norwegianDate(from) : null;
  return [tariff("ishavsveien", "app", "Kople app", "registered", ishavsveienUrl,
    ...(valid_from && valid_from > today ? [{ energy, notes: `The page only states the price for 22 kW that applies from ${valid_from}.` }] : []),
    { ...all, valid_from },
  )];
}

export const ishavsveien = simple("ishavsveien", "Ishavsveien", ishavsveienUrl, parseIshavsveien);

const ragdeUrl = "https://ragde.no/charge/";

export function parseRagde(html: string): ParsedTariff[] {
  const text = pageText(html);
  const prices = (label: string, rule: Pick<Energy, "current">): Energy[] => {
    const [south, north] = find(text, new RegExp(
      String.raw`Priser for ${label} Oslo & Sør-Norge (fra \d+,\d+ kr/kWh) Nord & Midt Norge (fra \d+,\d+ kr/kWh)`), `Ragde Charge: ${label}`);
    return [
      { ...parsePrice(south!, "NOK"), ...rule, location: { id: "south", name: "Oslo & Sør-Norge" } },
      { ...parsePrice(north!, "NOK"), ...rule, location: { id: "north", name: "Nord & Midt Norge" } },
    ];
  };
  return [tariff("ragde", "adhoc", "Ragde Charge", "adhoc", ragdeUrl, { energy: [...prices("Destinasjonsladning", AC), ...prices("Lynlading", DC)] })];
}

export const ragde = simple("ragde", "Ragde Charge", ragdeUrl, parseRagde);

const trondheimUrl = "https://www.trondheim.kommune.no/parkering/innhold/parkere/elbil/";

export function parseTrondheim(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(priser på lading gjelder ved bruk av ladeapp eller -brikke fra Current\. Ved bruk av andre ladeapper vil det kunne påkomme et påslag)/, "Trondheim: conditions");
  const [from, normal, fast, rest] = find(text,
    /Priser gjeldende fra (\d+\. \p{L}+ \d{4}): Lading på normalladere: (kr\. \d+,\d+) pr\. kWt Lading på hurtig- og lynladere: (kr\. \d+,\d+) pr\. kWt(.*)/u, "Trondheim: prices");
  if (/ladere: kr|Priser gjeldende fra/.test(rest!)) throw new Error("Trondheim: several price lists");
  return [tariff("trondheim", "current", "Current", "registered", trondheimUrl, {
    valid_from: norwegianDate(from!),
    energy: [exact(normal!, AC), exact(fast!, DC)],
    notes: "With the app or a charging tag of Current, other apps may add a surcharge. Parking is charged separately.",
  })];
}

export const trondheim = simple("trondheim", "Trondheim kommune", trondheimUrl, parseTrondheim);
