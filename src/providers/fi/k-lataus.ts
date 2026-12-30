import type { FeeRule } from "../../schema.ts";
import { AC, find, pageText, type Provider } from "../../util.ts";
import { euros, exact, tariff } from "./common.ts";

const url = "https://www.k-auto.fi/k-lataus/";

const DC = { current: "DC", power_kw: { at_least: 50 } } as const;
const DAY = { from: "07:00", to: "20:00" };
const NIGHT = { from: "20:00", to: "07:00" };
const kwh = String.raw`(\d+,\d+ €\/kWh)`;
const perMinute = String.raw`\+(\d+,\d+ €)\/min`;
const windows = String.raw`klo 7\.00–20\.00 klo 20\.00–7\.00`;
const ac = String.raw`Peruslataus \(Type 2, max 22kW\)`;
const dc = String.raw`Suurteholataus \(CCS, CHAdeMO, 50 kW ja yli\)`;

export function parseKLataus(html: string) {
  const text = pageText(html);
  const app = find(text, new RegExp(
    `Hinnat rekisteröityneille K-Latauksen omilla asemilla ${ac} ${windows} Perushinta ${kwh} ${kwh} Kun lataus yli 2 h ${perMinute} – ` +
    `${dc} ${windows} Perushinta ${kwh} ${kwh} Kun lataus yli 1 h ${perMinute} ${perMinute} Hinnat ei-rekisteröityneille`), "K-Lataus: registered prices");
  const guest = find(text, new RegExp(
    `Hinnat ei-rekisteröityneille K-Latauksen omilla asemilla ${ac} Perushinta ${kwh} Kun lataus yli 2 h ${perMinute} ` +
    `${dc} Perushinta ${kwh} Kun lataus yli 1 h ${perMinute} Hinnat K-Latauksen kumppaniverkostossa`), "K-Lataus: prices without registration");
  find(text, /(Osalla K-Lataus-asemista on käytössä kellonaikaan sidottu vaihtuva hinnasto)/, "K-Lataus: note on other stations");
  if (app[5] !== app[6]) throw new Error("K-Lataus: blocking fee differs by time of day");

  const fee = (perMin: string, current: "AC" | "DC", time?: FeeRule["time"]): FeeRule =>
    ({ current, per_minute: euros(perMin), after_minutes: current === "AC" ? 120 : 60, max: null, ...(time ? { time } : {}) });
  const notes = "Some stations have other prices that change with the time of day, they are only shown in the app.";
  return [
    tariff({ id: "k-lataus-app", provider: "k-lataus", name: "Rekisteröityneille", kind: "registered" }, url, {
      energy: [
        exact(app[0]!, { ...AC, time: DAY }), exact(app[1]!, { ...AC, time: NIGHT }),
        exact(app[3]!, { ...DC, time: DAY }), exact(app[4]!, { ...DC, time: NIGHT }),
      ],
      blocking_fee: { status: "applies", rules: [fee(app[2]!, "AC", DAY), fee(app[5]!, "DC")] },
      notes: `The price at the start applies to the whole session. ${notes}`,
    }),
    tariff({ id: "k-lataus-adhoc", provider: "k-lataus", name: "Ei-rekisteröityneille", kind: "adhoc" }, url, {
      energy: [exact(guest[0]!, AC), exact(guest[2]!, DC)],
      blocking_fee: { status: "applies", rules: [fee(guest[1]!, "AC"), fee(guest[3]!, "DC")] },
      notes,
    }),
  ];
}

export const kLataus: Provider = {
  id: "k-lataus", name: "K-Lataus", url,
  load: async (fetchText) => parseKLataus(await fetchText(url, "fi")),
};
