import type { EnergyPrice } from "../../schema.ts";

/**
 * Prices per concession area as `location`, plus one general rule per current that spans all areas,
 * for stations whose area is unknown.
 */
export function withOverallRange(areas: EnergyPrice[], currents: readonly ("AC" | "DC")[]): EnergyPrice[] {
  const overall = currents.map((current): EnergyPrice => {
    const prices = areas.filter((e) => e.current === current).map((e) => e.price);
    if (!prices.length) throw new Error(`No ${current} prices found`);
    const [price, price_max] = [Math.min(...prices), Math.max(...prices)];
    return price === price_max ? { price, precision: "exact", current } : { price, price_max, precision: "range", current };
  });
  return [...overall, ...areas];
}
