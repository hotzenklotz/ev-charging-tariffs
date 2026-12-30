import { z } from "zod";
import { COUNTRIES, countryCodes, CURRENCIES, currencyCodes, type Currency } from "./country.ts";

export const isoDate = z.iso.date();
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** Local time in the `timezone` of the dataset. `to` is exclusive; from > to means the window crosses midnight. */
export const TimeWindow = z.strictObject({
  from: hhmm,
  to: hhmm,
  /** 1 = Monday … 7 = Sunday, referring to the start of the window. Missing = every day. */
  days: z.array(z.int().min(1).max(7)).min(1).optional(),
});

/** over and below are exclusive, at_least and up_to are inclusive */
const PowerRange = z.strictObject({
  over: z.number().optional(),
  at_least: z.number().optional(),
  below: z.number().optional(),
  up_to: z.number().optional(),
});
const Network = z.strictObject({ id: z.string(), name: z.string() });

// Amounts have no upper bound here because it depends on the currency, see assertPlausible.
const Amount = z.number().positive();

/** A price rule. Any missing restriction field means "always applies". */
export const EnergyPrice = z.strictObject({
  /** Per kWh in the currency of the dataset, incl. VAT */
  price: Amount,
  /** Upper end, only for precision "range" */
  price_max: Amount.optional(),
  /**
   * exact = fixed price, from = "starting at" price, some locations may cost more,
   * range = depends on the location or demand, between price and price_max
   */
  precision: z.enum(["exact", "from", "range"]),
  current: z.enum(["AC", "DC"]).optional(),
  power_kw: PowerRange.optional(),
  /** Only applies at the stations of this network, for roaming tariffs */
  network: Network.optional(),
  /** Per charging session, on top of the energy price */
  session_fee: Amount.optional(),
  location: z.strictObject({ id: z.string(), name: z.string() }).optional(),
  time: TimeWindow.optional(),
}).refine(
  (e) => (e.precision === "range") === (e.price_max !== undefined) && (e.price_max ?? Infinity) > e.price,
  "price_max is required for ranges only and must exceed price",
);

export const FeeRule = z.strictObject({
  current: z.enum(["AC", "DC"]).optional(),
  power_kw: PowerRange.optional(),
  network: Network.optional(),
  per_minute: Amount,
  /** Free minutes since the start of the session, unless after_charging is set */
  after_minutes: z.int().nonnegative(),
  /** The free minutes start when charging ends, not when the session starts */
  after_charging: z.literal(true).optional(),
  /** Maximum per session, null = none stated */
  max: Amount.nullable(),
  /** Only minutes within this window are charged */
  time: TimeWindow.optional(),
  /** Only applies if the charging session starts within this window */
  session_start: TimeWindow.optional(),
});

export const BlockingFee = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("none") }),
  z.strictObject({ status: z.literal("unknown") }),
  z.strictObject({
    /** possible = only at some locations, according to the provider */
    status: z.enum(["applies", "possible"]),
    rules: z.array(FeeRule).min(1),
  }),
]);

export const Terms = z.strictObject({
  base_fee: z.strictObject({
    amount: Amount,
    per: z.enum(["month", "year"]),
    /** Only if it differs from the currency of the dataset */
    currency: z.enum(currencyCodes).optional(),
  }).nullable(),
  /** Empty = price not publicly known, see notes */
  energy: z.array(EnergyPrice),
  blocking_fee: BlockingFee,
  source: z.strictObject({
    url: z.url(),
    /** scraped = automatic, reviewed = a human read it off an image, manual = maintained by hand,
     * third_party = automatic, but from ADAC or the press instead of the provider */
    method: z.enum(["scraped", "reviewed", "manual", "third_party"]),
  }),
  notes: z.string().optional(),
});

export const Version = Terms.extend({
  valid_from: isoDate,
  /** published = date given by the provider, observed = day we first saw the price */
  valid_from_basis: z.enum(["published", "observed"]),
  valid_until: isoDate.nullable(),
});

export const Eligibility = z.strictObject({
  type: z.enum(["energy_contract", "membership", "vehicle"]),
  description: z.string(),
});

const tariffMeta = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  provider: z.string(),
  name: z.string(),
  kind: z.enum(["adhoc", "registered", "subscription"]),
  /** own_network = prices at the stations of the provider, roaming = at those of others */
  scope: z.enum(["own_network", "roaming"]),
  /** Who may use the tariff. Missing = anyone. */
  eligibility: Eligibility.optional(),
};

export const Tariff = z.strictObject({ ...tariffMeta, versions: z.array(Version).min(1) });
/** What a provider returns: no history yet, date only if published. */
export const ParsedTariff = z.strictObject({
  ...tariffMeta,
  scope: tariffMeta.scope.optional(), // own_network
  versions: z.array(Terms.extend({ valid_from: isoDate.nullable() })).min(1),
});

export const Dataset = z.strictObject({
  schema_version: z.literal(1),
  country: z.enum(countryCodes.map((c) => c.toUpperCase())),
  currency: z.enum(currencyCodes),
  vat_included: z.literal(true),
  timezone: z.enum(Object.values(COUNTRIES).map((c) => c.timezone)),
  providers: z.array(z.strictObject({ id: z.string(), name: z.string(), url: z.url() })),
  tariffs: z.array(Tariff),
});

/** Per country code */
export const Status = z.partialRecord(z.enum(countryCodes), z.strictObject({
  checked_on: isoDate,
  providers: z.record(z.string(), z.strictObject({
    status: z.enum(["ok", "needs_review", "error"]),
    last_success: isoDate.nullable(),
    message: z.string().optional(),
  })),
}));

/** Throws on amounts that hint at a parser error, such as 54 instead of 0.54. */
export function assertPlausible(tariff: { id: string; versions: Terms[] }, currency: Currency): void {
  const check = (what: string, value: number | undefined, min: number, max: number, unit: Currency = currency) => {
    const { scale } = CURRENCIES[unit];
    if (value !== undefined && (value < min * scale || value > max * scale))
      throw new Error(`${tariff.id}: implausible ${what} ${value} ${unit}`);
  };
  for (const v of tariff.versions) {
    check("base fee", v.base_fee?.amount, 0.1, 300, v.base_fee?.currency);
    for (const e of v.energy) {
      check("price", e.price, 0.05, 1.5);
      check("price", e.price_max, 0.05, 1.5);
      check("session fee", e.session_fee, 0, 5);
    }
    if ("rules" in v.blocking_fee) for (const r of v.blocking_fee.rules) check("blocking fee", r.per_minute, 0, 2);
  }
}

export type TimeWindow = z.infer<typeof TimeWindow>;
export type EnergyPrice = z.infer<typeof EnergyPrice>;
export type FeeRule = z.infer<typeof FeeRule>;
export type BlockingFee = z.infer<typeof BlockingFee>;
export type Terms = z.infer<typeof Terms>;
export type Version = z.infer<typeof Version>;
export type Tariff = z.infer<typeof Tariff>;
export type ParsedTariff = z.infer<typeof ParsedTariff>;
export type Dataset = z.infer<typeof Dataset>;
export type Status = z.infer<typeof Status>;
