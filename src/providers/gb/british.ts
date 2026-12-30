import type { ParsedTariff, Terms, TimeWindow } from "../../schema.ts";

/** "7am", "12am", "midnight" or "19:00" as "HH:MM" */
export function clock(text: string): string {
  const m = text.toLowerCase().match(/^(?:(\d{1,2})(am|pm)|(\d\d:\d\d)|(midnight))$/);
  if (!m || (m[1] && !(Number(m[1]) >= 1 && Number(m[1]) <= 12))) throw new Error(`Cannot read time "${text}"`);
  if (m[3]) return m[3];
  const hour = m[4] ? 0 : Number(m[1]) % 12 + (m[2] === "pm" ? 12 : 0);
  return `${String(hour).padStart(2, "0")}:00`;
}

/** Reads "7am-8pm", "12am–7am" or "22:00 – 06:00". */
export function window(text: string, days?: number[]): TimeWindow {
  const [from, to, ...rest] = text.split(/ ?[–-] ?/);
  if (!from || !to || rest.length) throw new Error(`Cannot read time window "${text}"`);
  return { from: clock(from), to: clock(to), ...(days ? { days } : {}) };
}

/** Throws unless the windows cover each hour of the day exactly once. */
export function assertFullDay(windows: TimeWindow[], what: string): void {
  const hour = (t: string) => {
    if (!t.endsWith(":00")) throw new Error(`${what}: time window does not start on the hour`);
    return Number(t.slice(0, 2));
  };
  const hours = windows.flatMap(({ from, to }) =>
    Array.from({ length: (hour(to) - hour(from) + 24) % 24 || 24 }, (_, i) => (hour(from) + i) % 24));
  if (hours.length !== 24 || new Set(hours).size !== 24) throw new Error(`${what}: time windows do not cover the day exactly once`);
}

/** A tariff with a single, undated version. Fields that are not given have no base fee and an unknown blocking fee. */
export function tariff(
  meta: Omit<ParsedTariff, "versions">,
  terms: Pick<Terms, "energy" | "source"> & Partial<Terms>,
): ParsedTariff {
  return { ...meta, versions: [{ valid_from: null, base_fee: null, blocking_fee: { status: "unknown" }, ...terms }] };
}
