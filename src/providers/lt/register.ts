import { z } from "zod";
import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { addDays, cents, NeedsReview, squash, type Provider } from "../../util.ts";
import { DC, range, tariff } from "./common.ts";

/**
 * Operators have to report their stations and prices to the national register of the state road company Via Lietuva, which
 * publishes them as open data (OCPI, CC BY 4.0). Only used for networks without readable prices on their own website.
 */
const siteUrl = "https://ev.vialietuva.lt/";
const locationsUrl = `${siteUrl}ocpi/2.3.0/locations?offset=0&limit=5000`;
const tariffsUrl = `${siteUrl}ocpi/2.3.0/tariffs`;

const list = <T extends z.ZodType>(item: T) => z.object({ status_code: z.literal(1000), data: z.array(item) });
const Location = z.object({
  name: z.string(),
  operator: z.object({ name: z.string() }).nullish(),
  owner: z.object({ name: z.string() }).nullish(),
  evses: z.array(z.object({
    last_updated: z.string(),
    connectors: z.array(z.object({ power_type: z.string(), max_electric_power: z.number().nullish(), tariff_ids: z.array(z.string()).nullish() })),
  })),
});
const RegisterTariff = z.object({
  id: z.string(),
  currency: z.string(),
  tax_included: z.string().nullish(),
  elements: z.array(z.object({
    price_components: z.array(z.object({ type: z.string(), price: z.coerce.number(), vat: z.coerce.number().nullish() })),
  })),
});
type Location = z.infer<typeof Location>;
type RegisterTariff = z.infer<typeof RegisterTariff>;

type PowerClass = Pick<EnergyPrice, "current" | "power_kw">;
interface Network {
  id: string;
  name: string;
  isOwn(location: Location): boolean;
  /** Well below the number of stations at the time of writing */
  minStations: number;
  classes: PowerClass[];
  /** VAT rate in percent where the register does not state one. Only set if checked against published prices. */
  vat?: number;
  /** One price per class is expected, otherwise the parser fails */
  uniform: boolean;
  /** Share of connectors that must have a price, 0.8 by default */
  minPriced?: number;
  notes?: string;
}

const inClass = ({ current, power_kw: p }: PowerClass, isAc: boolean, kw: number) =>
  (current === "AC") === isAc && (!p || (kw > (p.over ?? 0) && kw <= (p.up_to ?? Infinity)));

/** Prices incl. VAT, undefined if they are missing or more than a price per kWh and per session */
function grossPrice(t: RegisterTariff | undefined, vat: number | undefined) {
  if (t?.currency !== "EUR") return undefined;
  const distinct = new Set(t.elements.map(({ price_components: parts }) => {
    const charged = parts.filter((p) => p.price > 0);
    const [energy, session] = ["ENERGY", "FLAT"].map((type) => charged.filter((p) => p.type === type));
    if (energy!.length !== 1 || session!.length > 1 || charged.length !== energy!.length + session!.length) return "";
    return [energy![0]!, ...session!].map((p) => {
      if (t.tax_included === "YES") return cents(p.price);
      const rate = p.vat || vat;
      return rate ? cents(p.price * (1 + rate / 100)) : NaN; // OCPI defines prices as excl. VAT.
    }).join(" ");
  }));
  const [only] = distinct;
  if (distinct.size !== 1 || !only || only.includes("NaN")) return undefined;
  const [price, session_fee] = only.split(" ").map(Number);
  return { price: price!, session_fee };
}

export function parseRegister(locationsJson: string, tariffsJson: string, network: Network, today: string): ParsedTariff[] {
  const what = `Via Lietuva register, ${network.name}`;
  const tariffs = new Map(list(RegisterTariff).parse(JSON.parse(tariffsJson)).data.map((t) => [t.id, t]));
  const own = list(Location).parse(JSON.parse(locationsJson)).data.filter(network.isOwn);
  if (own.length < network.minStations) throw new Error(`${what}: only ${own.length} stations`);
  const latest = own.flatMap((l) => l.evses.map((e) => e.last_updated.slice(0, 10))).sort().at(-1) ?? "";
  if (today > addDays(latest || "2000-01-01", 14)) throw new NeedsReview(`${what}: nothing reported since ${latest}`);

  const connectors = own.flatMap((l) => l.evses.flatMap((e) => e.connectors)).map((c) => ({
    isAc: c.power_type.startsWith("AC"),
    kw: (c.max_electric_power ?? 0) / 1000,
    price: c.tariff_ids?.length === 1 ? grossPrice(tariffs.get(c.tariff_ids[0]!), network.vat) : undefined,
  }));
  const unmatched = connectors.filter((c) => !network.classes.some((rule) => inClass(rule, c.isAc, c.kw)));
  if (unmatched.length > connectors.length / 50) throw new Error(`${what}: ${unmatched.length} connectors with unexpected power`);

  const typical: string[] = [];
  const energy = network.classes.map((rule) => {
    const label = `${what}, ${JSON.stringify(rule)}`;
    const matching = connectors.filter((c) => inClass(rule, c.isAc, c.kw));
    const priced = matching.flatMap((c) => c.price ?? []);
    if (!priced.length || priced.length < matching.length * (network.minPriced ?? 0.8)) throw new Error(`${label}: too few prices`);
    // Single stations with a different price are ignored.
    const count = (price: number) => priced.filter((p) => p.price === price).length;
    const common = priced.filter((p) => count(p.price) >= priced.length / 50);
    const amounts = common.map((p) => p.price);
    const [low, high] = [Math.min(...amounts), Math.max(...amounts)];
    if (network.uniform && low !== high) throw new Error(`${label}: several prices, ${low} to ${high}`);
    typical.push(`${amounts.reduce((a, b) => count(b) > count(a) ? b : a)} €/kWh for ${rule.current}`);
    const sessionFees = new Set(common.map((p) => p.session_fee));
    if (sessionFees.size !== 1) throw new Error(`${label}: several session fees`);
    const [session_fee] = sessionFees;
    return range(low, high, session_fee ? { ...rule, session_fee } : rule);
  });
  return [tariff({ id: `${network.id}-adhoc`, provider: network.id, name: "Ad hoc", kind: "adhoc" }, siteUrl, {
    energy,
    notes: `${network.notes ? `${network.notes} ` : ""}${network.uniform ? "" : `The most common price is ${typical.join(" and ")}. `}The register does not say which way of payment the price applies to, the app may differ. ` +
      "Data: Via Lietuva (ev.vialietuva.lt), license CC BY 4.0, summarised and shown incl. VAT.",
  }, "third_party")];
}

const isInbalance = (l: Location) => l.operator?.name === "In Balance grid, UAB";
/** Inbalance runs stations of others and names them "<address> | <network> | Inbalance grid" */
const isPartOf = (l: Location, network: string) => isInbalance(l) && squash(l.name).toLowerCase().includes(`| ${network} |`);
const STATE_ROADS = "via lietuva";
const VILNIUS = "vilniaus apšvietimas";

// The prices of the networks run by Inbalance have no VAT rate in the register. With 21 % they match the published prices:
// 0.24 and 0.25 are 0.29 and 0.30 € in Vilnius, 0.38 is 0.46 € on state roads.
export const networks = {
  enefit: {
    id: "enefit", name: "Enefit", isOwn: (l) => l.operator?.name === "Enefit, UAB", minStations: 80, uniform: true,
    classes: [{ current: "AC" }, { ...DC, power_kw: { up_to: 50 } }, { ...DC, power_kw: { over: 50 } }],
  },
  inbalance: {
    id: "inbalance-grid", name: "Inbalance grid", uniform: false, minPriced: 0.6, vat: 21, minStations: 110,
    isOwn: (l) => isInbalance(l) && !isPartOf(l, STATE_ROADS) && !isPartOf(l, VILNIUS),
    classes: [{ current: "AC" }, DC],
    notes: "Range over the stations without rare prices. Some stations have no price in the register. Does not include the stations of Via Lietuva and Vilniaus apšvietimas.",
  },
  vilnius: {
    id: "vilniaus-apsvietimas", name: "Vilniaus apšvietimas (Vilnius)", isOwn: (l) => isPartOf(l, VILNIUS), minStations: 250, uniform: true, vat: 21,
    classes: [{ current: "AC", power_kw: { up_to: 11 } }, { current: "AC", power_kw: { over: 11 } }, DC],
    notes: "Municipal network of Vilnius, mostly at lamp posts, run by Inbalance grid.",
  },
  kaunas: {
    id: "kaunas", name: "Kauno miesto savivaldybė (Kaunas)", isOwn: (l) => l.owner?.name === "Kauno miesto savivaldybės administracija",
    minStations: 12, uniform: true, classes: [{ current: "AC" }, DC],
    notes: "Stations owned by the city of Kaunas, run by Stuart Energy.",
  },
  stateRoads: {
    id: "via-lietuva", name: "Via Lietuva", isOwn: (l) => isPartOf(l, STATE_ROADS), minStations: 12, uniform: true, vat: 21,
    classes: [{ current: "AC" }, DC],
    notes: "Stations along state roads, run by Inbalance grid.",
  },
  neste: {
    id: "neste", name: "Neste", isOwn: (l) => l.operator?.name === "Neste Lietuva, UAB", minStations: 2, uniform: true, classes: [DC],
  },
} satisfies Record<string, Network>;

const provider = (network: Network): Provider => ({
  id: network.id, name: network.name, url: siteUrl,
  load: async (fetchText, today) => parseRegister(await fetchText(locationsUrl, "lt"), await fetchText(tariffsUrl, "lt"), network, today),
});

export const enefit = provider(networks.enefit);
export const inbalance = provider(networks.inbalance);
export const vilnius = provider(networks.vilnius);
export const kaunas = provider(networks.kaunas);
export const stateRoads = provider(networks.stateRoads);
export const neste = provider(networks.neste);
