import * as cheerio from "cheerio";
import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { parseAmount, parsePrice, squash, type Provider } from "../../util.ts";

const url = "https://www.aral.de/de/global/retail/pulse/tarife-bezahlmethoden.html";

const COLUMNS = [
  { header: "Ladesäulentarif", id: "aral-adhoc", kind: "adhoc" },
  { header: "Klassik-Tarif", id: "aral-klassik", kind: "registered" },
  { header: "Extra-Tarif", id: "aral-extra", kind: "subscription" },
  { header: "ADAC e-Charge Tarif", id: "aral-adac", kind: "registered", eligibility: { type: "membership", description: "ADAC members" } },
] as const;

const ROWS: { label: RegExp; rule: Pick<EnergyPrice, "current" | "power_kw"> }[] = [
  { label: /^DC.*über 50 kW/, rule: { current: "DC", power_kw: { over: 50 } } },
  { label: /^DC.*50 kW Ladeleistung oder weniger/, rule: { current: "DC", power_kw: { up_to: 50 } } },
  { label: /^AC.*22 kW Ladeleistung oder weniger/, rule: { current: "AC", power_kw: { up_to: 22 } } },
];

export function parseAral(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const tables: { validFrom: string | null; cells: string[][] }[] = [];
  let validFrom: string | null = null;
  // Document order: a heading "Neue Ladepreise ab DD.MM.YYYY" dates the table that follows it.
  $("h1,h2,h3,h4,h5,h6,table").each((_, el) => {
    const text = squash($(el).text());
    if (el.tagName !== "table") {
      const m = text.match(/Ladepreise ab (\d{2})\.(\d{2})\.(\d{4})/);
      if (!m && /preise.*\bab \d/i.test(text)) throw new Error(`Aral: cannot read date in "${text}"`);
      validFrom = m ? `${m[3]}-${m[2]}-${m[1]}` : null;
    } else if (text.includes("Ladesäulentarif") && text.includes("Monatliche Grundgebühr")) {
      tables.push({
        validFrom,
        cells: $(el).find("tr").toArray().map((tr) => $(tr).find("th,td").toArray().map((c) => squash($(c).text()))),
      });
    }
  });
  if (tables.length === 0) throw new Error("Aral: price table not found");

  // The fee example on the page (0,15 €/min) is about roaming at third-party stations.
  if (!/Bei Aral pulse Ladepunkten und [^.]{0,150} fällt keine Standzeitgebühr an\./.test(squash($.root().text())))
    throw new Error("Aral: statement on the blocking fee missing");

  return COLUMNS.map(({ header, ...meta }) => ({
    ...meta,
    provider: "aral",
    name: header,
    versions: tables.map(({ validFrom, cells }) => {
      const col = cells[0]!.indexOf(header);
      const row = (label: RegExp) => cells.find((r) => label.test(r[0]!))?.[col];
      if (col < 0) throw new Error(`Aral: column "${header}" missing`);
      const fee = row(/^Monatliche Grundgebühr/);
      if (!fee) throw new Error("Aral: base fee missing");
      return {
        valid_from: validFrom,
        base_fee: fee === "-" ? null : { amount: parseAmount(fee), per: "month" as const },
        energy: ROWS.map(({ label, rule }) => {
          const cell = row(label);
          if (!cell) throw new Error(`Aral: row ${label} missing`);
          return { ...parsePrice(cell), ...rule };
        }),
        blocking_fee: { status: "none" as const },
        source: { url, method: "scraped" as const },
      };
    }),
  }));
}

export const aral: Provider = {
  id: "aral", name: "Aral pulse", url,
  load: async (fetchText) => parseAral(await fetchText(url)),
};
