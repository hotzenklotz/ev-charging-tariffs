import type { EnergyPrice, Tariff, TimeWindow, Version } from "./schema.ts";
import { addDays, localDate } from "./util.ts";

export interface ChargeContext {
  at: Date;
  /** `timezone` of the dataset */
  timezone: string;
  current: "AC" | "DC";
  kw: number;
  locationId?: string;
  /** Operator of the station, only relevant for roaming tariffs */
  networkId?: string;
}

export function inWindow(at: Date, w: TimeWindow, timezone: string): boolean {
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit" }).format(at);
  const overnight = w.from > w.to;
  const inside = w.from === w.to || (overnight ? time >= w.from || time < w.to : time >= w.from && time < w.to);
  if (!inside || !w.days) return inside;
  // After midnight, the time still belongs to the window of the previous day.
  const today = localDate(at, timezone);
  const startDate = overnight && time < w.to ? addDays(today, -1) : today;
  return w.days.includes(new Date(`${startDate}T00:00:00Z`).getUTCDay() || 7);
}

export function versionAt(tariff: Tariff, at: Date, timezone: string): Version | undefined {
  const day = localDate(at, timezone);
  return tariff.versions.find((v) => v.valid_from <= day && (v.valid_until === null || day <= v.valid_until));
}

/** Matching price rule at a point in time; if several match, network beats location beats time beats general. */
export function priceAt(tariff: Tariff, ctx: ChargeContext): EnergyPrice | undefined {
  const rank = (e: EnergyPrice) => (e.network ? 4 : 0) + (e.location ? 2 : 0) + (e.time ? 1 : 0);
  return versionAt(tariff, ctx.at, ctx.timezone)?.energy
    .filter((e) =>
      (!e.current || e.current === ctx.current) &&
      (e.power_kw?.over === undefined || ctx.kw > e.power_kw.over) &&
      (e.power_kw?.at_least === undefined || ctx.kw >= e.power_kw.at_least) &&
      (e.power_kw?.below === undefined || ctx.kw < e.power_kw.below) &&
      (e.power_kw?.up_to === undefined || ctx.kw <= e.power_kw.up_to) &&
      (!e.network || e.network.id === ctx.networkId) &&
      (!e.location || e.location.id === ctx.locationId) &&
      (!e.time || inWindow(ctx.at, e.time, ctx.timezone)))
    .sort((a, b) => rank(b) - rank(a))[0];
}
