import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { addDays, NeedsReview, pageText, parsePrice, squash, type FetchText, type Provider } from "../../util.ts";

/** Weekly price overview of the automobile club FDM. Its tables are embedded from Infogram. */
export const fdmUrl = "https://fdm.dk/guides/elbil/se-prisen-lade-din-elbil-paa-en-offentlig-ladestander";

const MONTHS = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];

/** Links of the embedded tables */
export function fdmEmbeds(html: string): string[] {
  // Neither table states the unit or that the prices are without a subscription, only the article does.
  if (!/Priserne på strøm er uden abonnement.*hvad en 1 kWh koster/.test(pageText(html))) throw new Error("FDM: description of the prices has changed");
  const ids = [...html.matchAll(/data-id="(_\/\w+)"/g)].map((m) => m[1]);
  if (!ids.length) throw new Error("FDM: no embedded tables found");
  return ids.map((id) => `https://e.infogram.com/${id}`);
}

/** Rows of an embedded table and the date in its text after `heading` */
export function parseInfogram(html: string, heading: string, today: string): string[][] {
  const m = html.match(/window\.infographicData=(\{.*?\});?<\/script>/s);
  if (!m) throw new Error("FDM: data of the table not found");
  const texts: string[] = [];
  const charts: unknown[][][][] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node)) {
      if (key === "chartData") charts.push(value.data ?? value);
      else if (key === "text" && typeof value === "string") texts.push(squash(value));
      else walk(value);
    }
  };
  walk(JSON.parse(m[1]!));

  const date = texts.find((t) => t.startsWith(heading))?.slice(heading.length).match(/^ (\d{1,2})\. (\p{L}+) (\d{4})$/u);
  const month = date ? MONTHS.indexOf(date[2]!) + 1 : 0;
  if (!date || !month) throw new Error(`FDM: date after "${heading}" not found`);
  const asOf = `${date[3]}-${String(month).padStart(2, "0")}-${date[1]!.padStart(2, "0")}`;
  if (today > addDays(asOf, 45)) throw new NeedsReview(`FDM: "${heading}" has not been updated since ${asOf}`);
  if (charts.length !== 1 || charts[0]!.length !== 1) throw new Error("FDM: table not found unambiguously");
  return charts[0]![0]!.map((row) => row.map((cell) => {
    const value = cell && typeof cell === "object" && "value" in cell ? cell.value : cell;
    return squash(String(value ?? ""));
  }));
}

const LIST = "Listen er opdateret den";
const TESLA = "Tesla Supercharger priser pr.";

async function table(fetchText: FetchText, heading: string, today: string) {
  for (const url of fdmEmbeds(await fetchText(fdmUrl, "da"))) {
    const html = await fetchText(url, "da");
    if (html.includes(heading)) return parseInfogram(html, heading, today);
  }
  throw new Error(`FDM: table "${heading}" not found`);
}

const version = (energy: EnergyPrice[], notes: string): ParsedTariff["versions"][number] => ({
  valid_from: null, base_fee: null, energy,
  blocking_fee: { status: "unknown" },
  source: { url: fdmUrl, method: "third_party" },
  notes,
});

/** List price for rapid charging without a subscription */
export function fdmAdhoc(rows: string[][], provider: string, label: string): ParsedTariff {
  const row = rows.filter((r) => r[0] === label);
  if (row.length !== 1 || row[0]!.length !== 2) throw new Error(`FDM: "${label}" not found unambiguously`);
  return {
    id: `${provider}-adhoc`, provider, name: "Lynladning uden abonnement", kind: "adhoc",
    versions: [version([{ ...parsePrice(row[0]![1]!, "DKK"), current: "DC" }],
      "List price for rapid charging, weekly overview of FDM. Some stations have other prices, the app is often cheaper.")],
  };
}

export const loadFdmAdhoc = async (fetchText: FetchText, today: string, provider: string, label: string) =>
  fdmAdhoc(await table(fetchText, LIST, today), provider, label);

const fdmOnly = (id: string, name: string, url: string, label: string): Provider => ({
  id, name, url,
  load: async (fetchText, today) => [await loadFdmAdhoc(fetchText, today, id, label)],
});

export const clever = fdmOnly("clever", "Clever", "https://clever.dk/ladeloesninger/clever-go/", "Clever");
export const eon = fdmOnly("eon", "E.ON Drive", "https://www.eon.dk/", "E.ON Drive");
export const shell = fdmOnly("shell", "Shell Recharge", "https://www.shell.dk/private-customers/shell-ev-charging-station.html", "Shell/DCC");
export const nrgi = fdmOnly("nrgi", "NRGi", "https://zapp.dk/", "Zapp/NRGi");

/** Lowest and highest price of all Danish Superchargers in the table */
export function parseTesla(rows: string[][]): ParsedTariff[] {
  const [header, ...stations] = rows;
  const tariff = (id: string, name: string, kind: ParsedTariff["kind"], column: string, notes: string): ParsedTariff => {
    const i = header!.indexOf(column);
    if (i < 1 || stations.length < 10) throw new Error(`FDM: Tesla prices "${column}" not found`);
    const prices = stations.map((s) => parsePrice(s[i]!, "DKK")).flatMap((p) => [p.price, p.price_max ?? p.price]);
    const [price, price_max] = [Math.min(...prices), Math.max(...prices)];
    return {
      id, provider: "tesla", name, kind,
      versions: [version([{ price, ...(price < price_max ? { price_max, precision: "range" } : { precision: "exact" }), current: "DC" }], notes)],
    };
  };
  const source = "Range over all stations listed by FDM, differs per station.";
  return [
    {
      ...tariff("tesla-driver", "Supercharger for Tesla vehicles", "registered", "Tesla-ejere/abonnenter",
        `${source} Also applies to other brands with the Supercharging membership, whose monthly fee is not included here.`),
      eligibility: { type: "vehicle", description: "Tesla vehicles" },
    },
    tariff("tesla-adhoc", "Supercharger for other brands", "adhoc", "Ad hoc", source),
  ];
}

export const tesla: Provider = {
  id: "tesla", name: "Tesla Supercharger", url: "https://www.tesla.com/da_dk/supercharger",
  load: async (fetchText, today) => parseTesla(await table(fetchText, TESLA, today)),
};
