import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { AC, find, pageText, parseAmount, squash, type Provider } from "../../util.ts";

const url = "https://eleport.com/lv/uzlade/";

/** The page has one tab per country, all with the same layout. */
function latvianTab(html: string): string {
  const $ = cheerio.load(html);
  const tabs = $("[role=tab]").filter((_, e) => /^Latvija\b/.test(squash($(e).text())));
  const panels = new Set(tabs.map((_, e) => $(e).attr("aria-controls")).get());
  if (panels.size !== 1) throw new Error("Eleport: tab for Latvia not found unambiguously");
  return pageText($(`[id="${[...panels][0]}"]`).html() ?? "");
}

export function parseEleport(html: string): ParsedTariff[] {
  const text = latvianTab(html);
  const [ac, dc] = find(text, /^AC līdz 22 kW (\S+ €\/kWh) DC\+ līdz 400 kW (\S+ €\/kWh)\*? (?!DC|AC)/, "Eleport: prices");
  const [free, fee, from, to] = find(text,
    /Noteiktās vietās tiek piemērota maksa.*BEZMAKSAS LAIKA POSMS (\d+) min pēc uzlādes beigām DĪKSTĀVES MAKSA (\S+ €)\/min .*KAD TIEK PIEMĒROTA (\d\d:\d\d)–(\d\d:\d\d) katru dienu/,
    "Eleport: blocking fee");

  const all = [parseAmount(dc!)];
  if (/izņēmum/i.test(text)) {
    const [table] = find(text, /Uzlādes stacijas ar cenu izņēmumiem DC\+ \(virs 50 kW\) (.*)$/, "Eleport: stations with other prices");
    const exceptions = [...table!.matchAll(/\d+[.,]\d+ €\/kWh/g)].map((m) => parseAmount(m[0]));
    if (!exceptions.length) throw new Error("Eleport: no prices for stations with other prices");
    all.push(...exceptions);
  }
  const [low, high] = [Math.min(...all), Math.max(...all)];
  return [{
    id: "eleport-app", provider: "eleport", name: "Eleport App", kind: "registered",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [
        { price: parseAmount(ac!), precision: "exact", ...AC },
        low === high
          ? { price: low, precision: "exact", current: "DC" }
          : { price: low, price_max: high, precision: "range", current: "DC" },
      ],
      blocking_fee: { status: "possible", rules: [
        { per_minute: parseAmount(fee!), after_minutes: Number(free), after_charging: true, max: null, time: { from: from!, to: to! } },
      ] },
      source: { url, method: "scraped" },
      notes: `The page does not state a separate price without registration.${low === high ? "" : ` DC costs ${dc} except at some listed stations.`}`,
    }],
  }];
}

export const eleport: Provider = {
  id: "eleport", name: "Eleport", url,
  load: async (fetchText) => parseEleport(await fetchText(url, "lv")),
};
