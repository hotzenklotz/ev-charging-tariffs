import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { pageText, squash, type Provider } from "../../util.ts";
import { exact, find, pln, tariff } from "./common.ts";

const url = "https://www.tauron.pl/dla-domu/elektromobilnosc/tanie-ladowanie";

const WORKDAYS = [1, 2, 3, 4, 5];
const WEEKEND = [6, 7];

export function parseTauron(html: string, today: string): ParsedTariff[] {
  const [fee] = find(pageText(html), /Abonament w cenie (\d+,\d+ zł) miesięcznie daje Ci dostęp do dedykowanego cennika ładowania na publicznych stacjach eTAURON/, "Tauron: base fee");
  const $ = cheerio.load(html);
  const season = (heading: string) => {
    const h = $("h4").filter((_, el) => squash($(el).text()).endsWith(heading));
    const table = h.next().find("table");
    if (h.length !== 1 || table.length !== 1) throw new Error(`Tauron: table "${heading}" not found unambiguously`);
    find(squash(table.find("thead").text()), /^(Zakres godzinowy Stawka brutto \[zł\/kWh\] Dni robocze Weekendy\/święta)$/, "Tauron: table header");
    const rows = table.find("tbody tr").toArray().map((tr) => $(tr).children().toArray().map((td) => squash($(td).text())));
    const [cheap, other] = rows;
    if (rows.length !== 2 || other![0] !== "Pozostałe godziny" || other![1] !== other![2]) throw new Error(`Tauron: unexpected rows in "${heading}"`);
    const [from, to] = find(cheap![0]!, /^(\d\d:\d\d)-(\d\d:\d\d)$/, "Tauron: cheap hours");
    const prices = (cell: string, time?: { from: string; to: string; days: number[] }) => {
      const [ac, dc] = find(cell, /^AC: (\d+,\d+ zł), DC: (\d+,\d+ zł)$/, "Tauron: AC and DC price");
      return [exact(ac!, { current: "AC", ...(time && { time }) }), exact(dc!, { current: "DC", ...(time && { time }) })];
    };
    return [
      ...prices(other![1]!),
      ...prices(cheap![1]!, { from: from!, to: to!, days: WORKDAYS }),
      ...prices(cheap![2]!, { from: from!, to: to!, days: WEEKEND }),
    ];
  };
  const summer = season("Okres letni - kwiecień-wrzesień:");
  const winter = season("Okres zimowy - październik-marzec:");

  const [year, month] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  const isSummer = month >= 4 && month <= 9;
  const version = (energy: typeof summer, valid_from?: string) => ({
    ...(valid_from && { valid_from }),
    base_fee: { amount: pln(fee!), per: "month" as const },
    energy, blocking_fee: { status: "unknown" as const },
    notes: "Requires a written contract. The weekend prices also apply on public holidays. Without this subscription, prices are dynamic and only shown in the app.",
  });
  return [tariff({ id: "tauron-tanie-ladowanie", provider: "tauron", name: "Tanie Ładowanie", kind: "subscription" }, url, [
    version(isSummer ? summer : winter),
    version(isSummer ? winter : summer, isSummer ? `${year}-10-01` : `${month > 9 ? year + 1 : year}-04-01`),
  ])];
}

export const tauron: Provider = {
  id: "tauron", name: "TAURON", url,
  load: async (fetchText, today) => parseTauron(await fetchText(url, "pl"), today),
};
