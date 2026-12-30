import * as cheerio from "cheerio";
import { find, pageText, parseAmount, squash } from "../../util.ts";
import { exact, simple, tariff } from "./common.ts";

const url = "https://eleport.com/et/laadimine/";

export function parseEleport(html: string) {
  const $ = cheerio.load(html);
  // One tab per country
  const tab = $("button[role=tab]").filter((_, e) => /^Eesti\b/.test(squash($(e).text())));
  const panel = $(`[role=tabpanel][aria-labelledby="${tab.attr("data-tab-title-id")}"]`);
  if (tab.length !== 1 || panel.length !== 1) throw new Error("Eleport: tab for Estonia not found unambiguously");
  const [acKw, ac, slowKw, slow, fast, others] = find(pageText(`<body>${panel.html()}</body>`),
    /^AC kuni (\d+) kW (\S+ €\/kWh) DC kuni (\d+) kW (\S+ €\/kWh) DC\+ kuni \d+ kW (\S+ €\/kWh)\* Erisused hinnakirjas\* .*? Erihindadega laadimisjaamad DC\+ (.*)$/, "Eleport: prices");
  // "Rocca al Mare, Tallinn 0,46 €/kWh"
  const special = [...others!.matchAll(/(\d[.,]\d+ €)\/kWh/g)].map((m) => parseAmount(m[1]!));
  const standard = parseAmount(fast!);
  if (!special.length || special.some((p) => p <= standard)) throw new Error("Eleport: special prices are not above the standard price");
  return [tariff({ id: "eleport-adhoc", provider: "eleport", name: "Hinnakiri", kind: "adhoc" }, url, {
    energy: [
      exact(ac!, { current: "AC", power_kw: { up_to: Number(acKw) } }),
      exact(slow!, { current: "DC", power_kw: { up_to: Number(slowKw) } }),
      { price: standard, precision: "from", current: "DC", power_kw: { over: Number(slowKw) } },
    ],
    blocking_fee: { status: "unknown" },
    notes: `The page states one price and does not distinguish between app, card and one-time payment. ${special.length} locations cost up to ${Math.max(...special)} €/kWh above ${slowKw} kW. The page does not mention VAT.`,
  })];
}

export const eleport = simple("eleport", "Eleport", url, parseEleport);
