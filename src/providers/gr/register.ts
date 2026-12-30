import { inflateRawSync } from "node:zlib";
import { z } from "zod";
import { addDays, cents, NeedsReview } from "../../util.ts";
import type { Energy } from "./common.ts";

/**
 * Operators have to report their stations and ad hoc prices to the register MYFAH of the Ministry of Infrastructure and
 * Transport, which publishes them as open data (CC BY 4.0): stations once a day, prices every ten minutes.
 */
export const registerUrl = "https://electrokinisi.yme.gov.gr/public/HelpMyfah/PublicData/";
const fileUrl = (name: string) => `https://electrokinisi.yme.gov.gr/public/static_files/GR.IDRO.${name}.data.latest.json.zip`;

const evses = <T extends z.ZodType>(connector: T) => z.object({ Locations: z.array(z.object({
  party_id: z.string(),
  evses: z.array(z.object({ uid: z.string(), last_updated: z.string(), connectors: z.array(connector) })),
})) });
const Stations = evses(z.object({ id: z.string(), power_type: z.string(), max_electric_power: z.number().optional() }));
const Prices = evses(z.object({
  id: z.string(),
  _openapiTariffs: z.array(z.object({
    currency: z.string(),
    type: z.string().nullish(),
    elements: z.array(z.object({
      price_components: z.array(z.object({ type: z.string(), price: z.coerce.number(), vat: z.coerce.number().nullish() })),
    })),
  })).nullish(),
}));
export interface Register { stations: z.infer<typeof Stations>; prices: z.infer<typeof Prices> }

export const parseRegister = (stations: string, prices: string): Register => ({
  stations: Stations.parse(JSON.parse(stations.replace(/^\uFEFF/, ""))),
  prices: Prices.parse(JSON.parse(prices.replace(/^\uFEFF/, ""))),
});

/** Reads the only file of a zip archive. */
export function unzip(zip: Buffer): string {
  const end = zip.lastIndexOf("PK\x05\x06");
  if (end < 0 || zip.readUInt16LE(end + 10) !== 1) throw new Error("MYFAH: not a zip archive with a single file");
  const at = zip.readUInt32LE(end + 16);
  const start = zip.readUInt32LE(at + 42);
  const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
  const data = zip.subarray(from, from + zip.readUInt32LE(at + 20));
  return (zip.readUInt16LE(at + 10) ? inflateRawSync(data, { maxOutputLength: 300e6 }) : data).toString("utf8");
}

// The shared fetchText would garble a binary file.
async function fetchFile(name: string): Promise<string> {
  const res = await fetch(fileUrl(name), { headers: { "user-agent": "ev-charging-tariffs-bot/0.1" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${fileUrl(name)}`);
  return unzip(Buffer.from(await res.arrayBuffer()));
}

let register: Promise<Register> | undefined;
/** Downloaded only once, although several operators use it */
export const loadRegister = () => register ??= Promise.all([fetchFile("static"), fetchFile("dynamic")]).then(([s, p]) => parseRegister(s, p));

export type PowerClass = Pick<Energy, "current" | "power_kw">;

const inClass = ({ current, power_kw: p }: PowerClass, isAc: boolean, kw: number) =>
  (current === "AC") === isAc && kw > (p?.over ?? -1) && kw >= (p?.at_least ?? 0) && kw < (p?.below ?? Infinity) && kw <= (p?.up_to ?? Infinity);

/** Ad hoc price incl. VAT, undefined if there is none or if it consists of more than an energy price */
function grossPrice(tariff: NonNullable<z.infer<typeof Prices>["Locations"][number]["evses"][number]["connectors"][number]["_openapiTariffs"]>[number]) {
  const parts = tariff.elements.flatMap((e) => e.price_components).filter((c) => c.price > 0);
  const [part] = parts;
  if (tariff.currency !== "EUR" || tariff.type !== "AD_HOC_PAYMENT" || parts.length !== 1 || part!.type !== "ENERGY" || !part!.vat) return undefined;
  return cents(part!.price * (1 + part!.vat / 100)); // The register uses OCPI, which defines prices as excl. VAT.
}

/** The prices of an operator per power class, without those that apply at less than a tenth of the connectors */
export function registerPrices({ stations, prices }: Register, party: string, classes: PowerClass[], today: string): number[][] {
  const own = <T>(locations: { party_id: string; evses: T[] }[]) => locations.filter((l) => l.party_id === party).flatMap((l) => l.evses);
  const reported = own(prices.Locations);
  const latest = reported.map((e) => e.last_updated.slice(0, 10)).sort().at(-1);
  if (!latest) throw new Error(`MYFAH: no stations of ${party}`);
  if (today > addDays(latest, 14)) throw new NeedsReview(`MYFAH: ${party} has not reported anything since ${latest}`);

  const byConnector = new Map(reported.flatMap((e) => e.connectors.map((c) => [`${e.uid} ${c.id}`, c._openapiTariffs ?? []] as const)));
  const connectors = own(stations.Locations).flatMap((e) => e.connectors.map((c) => ({
    isAc: c.power_type.startsWith("AC"),
    kw: (c.max_electric_power ?? 0) / 1000,
    prices: new Set((byConnector.get(`${e.uid} ${c.id}`) ?? []).map(grossPrice).filter((p) => p !== undefined)),
  })));

  return classes.map((rule) => {
    const matching = connectors.filter((c) => inClass(rule, c.isAc, c.kw));
    const priced = matching.filter((c) => c.prices.size);
    const label = `${party} ${rule.current} ${JSON.stringify(rule.power_kw ?? {})}`;
    if (!priced.length || priced.length < matching.length * 0.8) throw new Error(`MYFAH: ${label}: too few prices`);
    const count = new Map<number, number>();
    for (const price of priced.flatMap((c) => [...c.prices])) count.set(price, (count.get(price) ?? 0) + 1);
    return [...count].filter(([, n]) => n >= priced.length / 10).map(([price]) => price).sort((a, b) => a - b);
  });
}
