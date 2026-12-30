import type { EnergyPrice, Tariff, TimeWindow, Version } from "./schema.ts";
import { addDays, berlinDate } from "./util.ts";

export interface ChargeContext {
  at: Date;
  current: "AC" | "DC";
  kw: number;
  locationId?: string;
  /** Operator of the station, only relevant for roaming tariffs */
  networkId?: string;
}

/** Uses the time of Berlin, which is the same in all countries covered. */
export function inWindow(at: Date, w: TimeWindow): boolean {
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(at);
  const overnight = w.from > w.to;
  const inside = w.from === w.to || (overnight ? time >= w.from || time < w.to : time >= w.from && time < w.to);
  if (!inside || !w.days) return inside;
  // After midnight, the time still belongs to the window of the previous day.
  const startDate = overnight && time < w.to ? addDays(berlinDate(at), -1) : berlinDate(at);
  return w.days.includes(new Date(`${startDate}T00:00:00Z`).getUTCDay() || 7);
}

export function versionAt(tariff: Tariff, at: Date): Version | undefined {
  const day = berlinDate(at);
  return tariff.versions.find((v) => v.valid_from <= day && (v.valid_until === null || day <= v.valid_until));
}

/** Matching price rule at a point in time; if several match, network beats location beats time beats general. */
export function priceAt(tariff: Tariff, ctx: ChargeContext): EnergyPrice | undefined {
  const rank = (e: EnergyPrice) => (e.network ? 4 : 0) + (e.location ? 2 : 0) + (e.time ? 1 : 0);
  return versionAt(tariff, ctx.at)?.energy
    .filter((e) =>
      (!e.current || e.current === ctx.current) &&
      (e.power_kw?.over === undefined || ctx.kw > e.power_kw.over) &&
      (e.power_kw?.at_least === undefined || ctx.kw >= e.power_kw.at_least) &&
      (e.power_kw?.below === undefined || ctx.kw < e.power_kw.below) &&
      (e.power_kw?.up_to === undefined || ctx.kw <= e.power_kw.up_to) &&
      (!e.network || e.network.id === ctx.networkId) &&
      (!e.location || e.location.id === ctx.locationId) &&
      (!e.time || inWindow(ctx.at, e.time)))
    .sort((a, b) => rank(b) - rank(a))[0];
}
