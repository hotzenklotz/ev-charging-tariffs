import { z } from "zod";

export const isoDate = z.iso.date();
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** Local time in Europe/Berlin. `to` is exclusive; from > to means the window crosses midnight. */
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

/** A price rule. Any missing restriction field means "always applies". */
const Price = z.number().min(0.05).max(1.5);

export const EnergyPrice = z.strictObject({
  /** EUR/kWh incl. VAT. The bounds catch parser errors such as 54 instead of 0.54. */
  price: Price,
  /** Upper end, only for precision "range" */
  price_max: Price.optional(),
  /**
   * exact = fixed price, from = "starting at" price, some locations may cost more,
   * range = depends on the location, between price and price_max
   */
  precision: z.enum(["exact", "from", "range"]),
  current: z.enum(["AC", "DC"]).optional(),
  power_kw: PowerRange.optional(),
  /** Only applies at the stations of this network, for roaming tariffs */
  network: Network.optional(),
  /** EUR per charging session, on top of the energy price */
  session_fee: z.number().positive().max(5).optional(),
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
  per_minute: z.number().positive().max(2),
  /** Free minutes since the start of the session */
  after_minutes: z.int().nonnegative(),
  /** Maximum per session, null = none stated */
  max: z.number().positive().nullable(),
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
  base_fee: z.strictObject({ amount: z.number().positive().max(300), per: z.enum(["month", "year"]) }).nullable(),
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
  country: z.literal("DE"),
  currency: z.literal("EUR"),
  vat_included: z.literal(true),
  timezone: z.literal("Europe/Berlin"),
  providers: z.array(z.strictObject({ id: z.string(), name: z.string(), url: z.url() })),
  tariffs: z.array(Tariff),
});

export const Status = z.strictObject({
  checked_on: isoDate,
  providers: z.record(z.string(), z.strictObject({
    status: z.enum(["ok", "needs_review", "error"]),
    last_success: isoDate.nullable(),
    message: z.string().optional(),
  })),
});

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
