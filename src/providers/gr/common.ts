import type { ParsedTariff } from "../../schema.ts";

export type Version = ParsedTariff["versions"][number];
export type Energy = Version["energy"][number];
type Meta = Pick<ParsedTariff, "id" | "provider" | "name" | "kind">;
type Terms = Omit<Version, "source" | "valid_from" | "base_fee" | "blocking_fee"> & Partial<Version>;

/** Without base fee and with an unknown blocking fee, unless stated otherwise */
export const tariff = (meta: Meta, url: string, terms: Terms, method: Version["source"]["method"] = "scraped"): ParsedTariff => ({
  ...meta,
  versions: [{ valid_from: null, base_fee: null, blocking_fee: { status: "unknown" }, source: { url, method }, ...terms }],
});
