import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { squash, type Provider } from "../../util.ts";
import { exact, find, pln, tariff } from "./common.ts";

const url = "https://orlencharge.pl/cennik/";

export function parseOrlen(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  /** First cell and cell of the given column, per row. Promotional prices have a column of their own. */
  const column = (header: string) => {
    const tables = $("table").filter((_, t) => $(t).find("th").toArray().some((th) => squash($(th).text()) === header));
    if (tables.length !== 1) throw new Error(`Orlen: column "${header}" not found unambiguously`);
    const index = tables.find("th").toArray().findIndex((th) => squash($(th).text()) === header);
    return tables.find("tbody tr").toArray().map((tr) => {
      const cells = $(tr).children("td");
      return [squash(cells.eq(0).text()), squash(cells.eq(index).text())] as const;
    });
  };
  const energy = (["AC", "DC"] as const).map((current) => {
    const rows = column("Cena za ładowanie").filter(([label]) => label === current);
    if (rows.length !== 1) throw new Error(`Orlen: ${current} price not found unambiguously`);
    return exact(rows[0]![1], { current });
  });
  find(squash($("body").text()), /(Opłata za postój naliczana jest po \d+ minutach od rozpoczęcia ładowania)/, "Orlen: start of the free minutes");
  const rules = (["AC", "DC"] as const).map((current) => {
    const rows = column("Opłata za postój").filter(([label]) => label.startsWith(`${current} `));
    if (rows.length !== 1) throw new Error(`Orlen: ${current} blocking fee not found unambiguously`);
    const [minutes] = find(rows[0]![0], /^[AD]C po (\d+) min$/, `Orlen: free ${current} minutes`);
    const [rate] = find(rows[0]![1], /^(\d+,\d+ zł)\/min$/, `Orlen: ${current} blocking fee`);
    return { current, per_minute: pln(rate!), after_minutes: Number(minutes), max: null };
  });
  return [tariff({ id: "orlen-standard", provider: "orlen", name: "Cennik ORLEN Charge", kind: "registered" }, url, [{
    base_fee: null, energy, blocking_fee: { status: "applies", rules },
    notes: "Regular price in the ORLEN VITAY app, without temporary promotions.",
  }])];
}

export const orlen: Provider = {
  id: "orlen", name: "ORLEN Charge", url,
  load: async (fetchText) => parseOrlen(await fetchText(url, "pl")),
};
