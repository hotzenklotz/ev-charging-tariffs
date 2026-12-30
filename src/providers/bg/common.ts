import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, type Provider } from "../../util.ts";

/** The pages often state the unit in a heading or in an unusual spelling, so only the number is passed. */
export const eur = (number: string) => parseAmount(`${number} €`);

type Version = ParsedTariff["versions"][number];
export type Energy = Version["energy"][number];
type Terms = Omit<Version, "source" | "valid_from" | "base_fee" | "blocking_fee"> & Partial<Version>;

export const exact = (number: string, rule: Omit<Energy, "price" | "price_max" | "precision">): Energy =>
  ({ price: eur(number), precision: "exact", ...rule });

/** Without base fee and with an unknown blocking fee, unless stated otherwise */
export const tariff = (meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind">, url: string, terms: Terms): ParsedTariff => ({
  ...meta,
  versions: [{ valid_from: null, base_fee: null, blocking_fee: { status: "unknown" }, source: { url, method: "scraped" }, ...terms }],
});

/** `parse` receives the pages in the order of `urls`, the first one is shown as the provider's page. */
export const provider = (
  id: string, name: string, urls: [string, ...string[]], parse: (pages: string[], today: string) => ParsedTariff[],
): Provider => ({
  id, name, url: urls[0],
  load: async (fetchText, today) => parse(await Promise.all(urls.map((u) => fetchText(u, "bg"))), today),
});
