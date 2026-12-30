import type { ParsedTariff } from "../../schema.ts";
import { find, type Provider } from "../../util.ts";
import { eur, readCsv, tariff } from "./common.ts";

const url = "https://poslovni.ht.hr/e-mobilnost";

/** The page links several versions of the price list, the file names end with date and time. */
export function latestList(html: string, today: string): string {
  const links = [...html.matchAll(/https:\/\/media\.poslovni\.ht\.hr\/TOU\/[^"\\]*Cjenik(?: |%20)espots[^"\\]*_(\d{8}_\d{4})\.csv/g)]
    .map(([link, date]) => ({ link, date: date! }))
    .filter((l) => l.date.slice(0, 8) <= today.replaceAll("-", ""))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!links.length) throw new Error("Hrvatski Telekom: price list not found");
  return new URL(links[0]!.link).href;
}

export function parseHrvatskiTelekom(csv: string): ParsedTariff[] {
  const rows = readCsv(csv);
  const index = (title: string) => {
    const i = rows.findIndex((r) => r[0] === title);
    if (i < 0) throw new Error(`Hrvatski Telekom: "${title}" not found`);
    return i;
  };
  const [ac, dc, roaming] = ["AC - punionice priključne snage do 22 kW", "DC - punionice priključne snage iznad 22 kW", "Punionice drugih pružatelja usluge"].map(index);
  const section = (start: number, end: number) => {
    const [header, ...stations] = rows.slice(start + 1, end).filter((r) => r.some(Boolean));
    if (!header?.join(";").startsWith("ID punionice;Naziv punionice;Adresa;Mjerna jedinica naplate;Cijena za mjernu jedinicu naplate (s PDV-om);"))
      throw new Error("Hrvatski Telekom: columns have changed");
    const prices = stations.map((r) => {
      if (r[3] !== "kWh") throw new Error(`Hrvatski Telekom: unexpected unit for ${r[0]}`);
      return eur(find(r[4]!, /^(\d+,\d+) EUR$/, `Hrvatski Telekom: price of ${r[0]}`)[0]!);
    });
    if (!prices.length) throw new Error("Hrvatski Telekom: no stations");
    const [low, high] = [Math.min(...prices), Math.max(...prices)];
    return { count: prices.length, price: low === high ? { price: low, precision: "exact" as const } : { price: low, price_max: high, precision: "range" as const } };
  };
  const [slow, fast] = [section(ac!, dc!), section(dc!, roaming!)];
  return [tariff({ id: "hrvatski-telekom-espots", provider: "hrvatski-telekom", name: "espots", kind: "registered" }, url, {
    base_fee: null,
    energy: [
      { ...slow.price, current: "AC", power_kw: { up_to: 22 } },
      { ...fast.price, current: "DC", power_kw: { over: 22 } },
    ],
    blocking_fee: { status: "unknown" },
    notes: `Lowest and highest price of the ${slow.count} AC and ${fast.count} DC charging stations in the price list, which states one price per station. ` +
      "Paid with the espots app or a T-RFID card.",
  })];
}

export const hrvatskiTelekom: Provider = {
  id: "hrvatski-telekom", name: "Hrvatski Telekom (espots)", url,
  load: async (fetchText, today) => parseHrvatskiTelekom(await fetchText(latestList(await fetchText(url, "hr"), today), "hr")),
};
