import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { DC_BELOW_150, DC_FROM_150, pageText, parseAmount, type Provider } from "../../util.ts";
import { withOverallRange } from "./concession.ts";
import { slug, tables, upcomingDate } from "./dutch.ts";

const url = "https://incharge.vattenfall.nl/onze-tarieven";
const smartUrl = "https://incharge.vattenfall.nl/slim-laden";

const PER_KWH = "per kWh (incl. 21% btw)";
const NAME = /^Vattenfall InCharge (?:in|&) (.+)$/;

export function parseVattenfall(html: string, smartHtml: string, today: string): ParsedTariff[] {
  const all = tables(html).map(([header, ...rows]) => ({
    header: (header ?? []).map((c) => c.join(" ")),
    rows: rows.map((r) => r.map((c) => c.join(" "))).filter((r) => r[0]),
  }));
  const table = (what: string, matches: (header: string[]) => boolean) => {
    const found = all.filter((t) => matches(t.header));
    if (found.length !== 1) throw new Error(`Vattenfall: table of ${what} not found unambiguously`);
    return found[0]!;
  };
  const area = (label: string) => {
    const name = label.match(NAME)?.[1];
    if (!name) throw new Error(`Vattenfall: unknown row "${label}"`);
    return { id: slug(name), name };
  };
  const regions = table("municipal charge points", (h) => h[0] === "Waar" && h[1] === `Laadtarief ${PER_KWH}`);
  const northWest = table("the north-west", (h) => h[1] === `Piekuren laadtarief ${PER_KWH}` && h[2] === `Daluren laadtarief ${PER_KWH}`);
  const other = table("other charge points", (h) => h.length === 2 && h[0] === "" && h[1] === `Laadtarief ${PER_KWH}`);

  const peak = pageText(smartHtml).match(/piekuren op het stroomnet \(tussen (\d\d)\.00 tot (\d\d)\.00 en (\d\d)\.00 tot (\d\d)\.00\)/);
  if (!peak) throw new Error("Vattenfall: peak hours not found");
  const [start1, end1, start2, end2] = peak.slice(1).map((h) => `${h}:00`) as [string, string, string, string];

  const fixed: EnergyPrice[] = northWest.rows.flatMap(([label, high, low]) => {
    const rule = { precision: "exact" as const, current: "AC" as const, location: area(label!) };
    return [
      { price: parseAmount(high!), ...rule },
      ...(low === "NVT" ? [] : [{ from: end1, to: start2 }, { from: end2, to: start1 }].map((time) => ({ price: parseAmount(low!), ...rule, time }))),
    ];
  });
  const dc: EnergyPrice[] = other.rows.filter(([label]) => label !== "Vattenfall InCharge overige laadpalen").map(([label, price]) => {
    const m = label!.match(/^(.+) \((50|150) kW\)$/);
    if (!m) throw new Error(`Vattenfall: unknown row "${label}"`);
    return { price: parseAmount(price!), precision: "exact", ...(m[2] === "50" ? DC_BELOW_150 : DC_FROM_150), location: area(m[1]!) };
  });
  if (!regions.rows.length || !fixed.length || !dc.length) throw new Error("Vattenfall: prices missing");

  /** Areas without an announced price keep the current one. */
  const version = (column: 1 | 2, valid_from: string | null): ParsedTariff["versions"][number] => ({
    valid_from,
    base_fee: null,
    energy: withOverallRange([
      ...regions.rows.map((r): EnergyPrice => ({
        price: parseAmount(r[column] || r[1]!), precision: "exact", current: "AC", location: area(r[0]!),
      })),
      ...fixed, ...dc,
    ], ["AC"]),
    blocking_fee: { status: "unknown" },
    source: { url, method: "scraped" },
    notes: "Paid by QR code or with the Vattenfall card. Locations are concession areas, the AC range spans all of them. "
      + "Prices of other InCharge stations are only shown in the app. The off-peak price requires smart charging, which is on by default. "
      + "In some municipalities 0.01 EUR/kWh concession fee is added on new charge points.",
  });

  const versions = [version(1, null)];
  if (regions.header.length > 2) {
    const date = regions.header[2]!.match(/^Laadtarief per (\d+ \p{L}+) per kWh \(incl\. 21% btw\)$/u);
    if (!date || regions.header.length > 3) throw new Error("Vattenfall: cannot read announced prices");
    versions.push(version(2, upcomingDate(date[1]!, today)));
  }
  return [{ id: "vattenfall-incharge", provider: "vattenfall", name: "Vattenfall InCharge", kind: "adhoc", versions }];
}

export const vattenfall: Provider = {
  id: "vattenfall", name: "Vattenfall InCharge", url,
  load: async (fetchText, today) => {
    const [html, smart] = await Promise.all([fetchText(url, "nl"), fetchText(smartUrl, "nl")]);
    return parseVattenfall(html, smart, today);
  },
};
