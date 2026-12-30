import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount, type Provider } from "../../util.ts";
import { withOverallRange } from "./concession.ts";
import { slug, tables } from "./dutch.ts";

const url = "https://totalenergies.nl/elektrisch-rijden/vind-laadpunt";

const BLOCK = /^Blok \d+ ?: (\d\d:\d\d) – (\d\d:\d\d)$/;
const POWER = /^(\d+) ?kW$/;

/** The label holds the name of the area, optionally followed by time blocks or power levels with a price each. */
function parseRow(label: string[], amounts: string[], current: "AC" | "DC"): EnergyPrice[] {
  const levels = label.filter((l) => BLOCK.test(l) || POWER.test(l));
  const name = label.filter((l) => !levels.includes(l)).join(" ").replaceAll("*", "");
  if (!name || /Blok|\d ?kW/.test(name) || amounts.length !== (levels.length || 1)) throw new Error(`TotalEnergies: cannot read row "${label.join(" ")}"`);
  const location = { id: slug(name), name };
  let over: number | undefined;
  return amounts.map((amount, i) => {
    const rule = { price: parseAmount(amount), precision: "exact" as const, current };
    const block = levels[i]?.match(BLOCK);
    if (block) return { ...rule, location, time: { from: block[1]!, to: block[2]! } };
    const kw = Number(levels[i]?.match(POWER)?.[1] ?? NaN);
    if (Number.isNaN(kw)) return { ...rule, location };
    // The highest level has no upper bound.
    const power_kw = { ...(over === undefined ? {} : { over }), ...(i === levels.length - 1 ? {} : { up_to: kw }) };
    over = kw;
    return { ...rule, power_kw, location };
  });
}

export function parseTotalenergies(html: string): ParsedTariff[] {
  if (!/Op onze openbare laadpunten betaal je uitsluitend het geldende laadtarief per kWh\. Wij brengen geen blokkeertarieven, kleeftarieven of andere boetetarieven in rekening\./.test(pageText(html)))
    throw new Error("TotalEnergies: statement on blocking fees not found");
  const all = tables(html);
  const prices = (heading: string, current: "AC" | "DC") => {
    const found = all.filter(([header]) => header?.map((c) => c.join(" ")).join("|") === `${heading}|Laadtarief excl. btw|Laadtarief incl. btw`);
    if (found.length !== 1 || found[0]!.length < 2) throw new Error(`TotalEnergies: table "${heading}" not found unambiguously`);
    return found[0]!.slice(1).flatMap(([label, , inclVat]) => parseRow(label ?? [], inclVat ?? [], current));
  };
  return [{
    id: "totalenergies-adhoc", provider: "totalenergies", name: "Laadtarief", kind: "adhoc",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: withOverallRange([...prices("Reguliere laders (AC)", "AC"), ...prices("Snelladers (DC)", "DC")], ["AC", "DC"]),
      blocking_fee: { status: "none" },
      source: { url, method: "scraped" },
      notes: "Locations are concession areas, the ranges span all of them. Adjusted quarterly. In Utrecht the AC price includes smart charging "
        + "(default), without it a higher price applies. In ten municipalities of the Zuidwest region AC is 0.01 EUR/kWh cheaper.",
    }],
  }];
}

export const totalenergies: Provider = {
  id: "totalenergies", name: "TotalEnergies", url,
  load: async (fetchText) => parseTotalenergies(await fetchText(url, "nl")),
};
