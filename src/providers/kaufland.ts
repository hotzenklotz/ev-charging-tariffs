import * as cheerio from "cheerio";
import type { ParsedTariff } from "../schema.ts";
import { AC, DC_BELOW_150, DC_FROM_150, parseAmount, squash, type Provider } from "../util.ts";

const url = "https://filiale.kaufland.de/service/e-ladestationen.html";
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

export function parseKaufland(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const text = squash($("body").text());

  const version = (amounts: string[], valid_from: string | null): ParsedTariff["versions"][number] => ({
    valid_from,
    base_fee: null,
    energy: [AC, DC_BELOW_150, DC_FROM_150].map((rule, i) => ({ price: parseAmount(amounts[i]!), precision: "exact", ...rule })),
    blocking_fee: { status: "unknown" },
    source: { url, method: "scraped" },
  });
  const current = (id: string) => {
    const m = squash($(id).text()).match(/AC: (\d+,\d+ Euro) je kWh ?DC: (\d+,\d+ Euro) je kWh ?HPC: (\d+,\d+ Euro) je kWh \(ab einer Leistung von 150 kW/);
    if (!m) throw new Error(`Kaufland: prices in ${id} not found`);
    return version(m.slice(1), null);
  };

  const app = [current("#preis-ladevorgang")];
  const next = text.match(/Ab (\d+)\. (\p{L}+) (\d{4}) wird das Laden/u);
  if (next) {
    const m = text.match(/Mit der Kaufland-App .{0,80}für (\d+ Cent)\/kWh \(AC bis 22 kW\), (\d+ Cent)\/kWh \(DC\) und (\d+ Cent)\/kWh \(HPC\)/);
    const month = MONTHS.indexOf(next[2]!) + 1;
    if (!m || !month) throw new Error("Kaufland: cannot read announced prices");
    app.push(version(m.slice(1), `${next[3]}-${String(month).padStart(2, "0")}-${next[1]!.padStart(2, "0")}`));
  }
  return [
    { id: "kaufland-app", provider: "kaufland", name: "Kaufland-App", kind: "registered", versions: app },
    { id: "kaufland-adhoc", provider: "kaufland", name: "Laden ohne App", kind: "adhoc", versions: [current("#ladevorgang-kosten-ohne-app")] },
  ];
}

export const kaufland: Provider = {
  id: "kaufland", name: "Kaufland", url,
  load: async (fetchText) => parseKaufland(await fetchText(url)),
};
