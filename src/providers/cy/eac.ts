import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { AC, find, pageText, parseAmount, squash, type Provider } from "../../util.ts";

const url = "https://www.eac.com.cy/en/non-regulated-activities/e-charge/";

export function parseEac(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(The rates \(€\/kWh charges\) of the e-charge service, including VAT, are shown in the table below:) Period/, "EAC: rates incl. VAT");
  // Both kinds of customers are described above the only price table.
  find(text, /(Customers with no enrolment in the e-charge app:)/, "EAC: customers without enrolment");
  find(text, /(up to 22kW ?\(3-Ph\) during normal charging and up to 120kW DC during fast charging)/, "EAC: power of normal and fast charging");

  const $ = cheerio.load(html);
  const tables = $("table").toArray().filter((el) => $(el).text().includes("€/kWh"));
  if (tables.length !== 1) throw new Error(`EAC: ${tables.length} price tables instead of one`);
  const [header, ...rows] = $(tables[0]!).find("tr").toArray()
    .map((tr) => $(tr).children().toArray().map((cell) => squash($(cell).text())));
  if (header?.length !== 3 || header[0] !== "Period") throw new Error("EAC: price table has an unknown format");
  // A second row would be a new period, whose dates have to be understood first.
  const row = rows[0];
  if (rows.length !== 1 || row?.length !== 3) throw new Error("EAC: not exactly one period");
  const [since] = find(row[0]!, /^(\p{L}+ \d{4}) ?[-–]$/u, "EAC: open period");
  const price = (label: string) => {
    const column = header.indexOf(`${label} €/kWh`);
    if (column < 0) throw new Error(`EAC: column "${label}" not found`);
    return { price: parseAmount(`${row[column]} €/kWh`), precision: "exact" } as const;
  };

  const versions: ParsedTariff["versions"] = [{
    valid_from: null,
    base_fee: null,
    energy: [{ ...price("Normal Charging"), ...AC }, { ...price("Fast Charging"), current: "DC" }],
    blocking_fee: { status: "unknown" },
    source: { url, method: "scraped" },
    notes: `According to the page, the prices apply since ${since}. Charging is started and paid in the e-charge app, with or without an account.`,
  }];
  return [
    { id: "eac-registered", provider: "eac", name: "e-charge", kind: "registered", versions },
    { id: "eac-adhoc", provider: "eac", name: "e-charge without enrolment", kind: "adhoc", versions },
  ];
}

export const eac: Provider = {
  id: "eac", name: "EAC e-charge", url,
  load: async (fetchText) => parseEac(await fetchText(url, "en")),
};
