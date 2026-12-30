import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, type Provider } from "../../util.ts";
import { exact, readCsv, tariff } from "./common.ts";

const url = "https://eleport.com/hr/punjenje/";

/** The price list of the Croatian company. Its tax number comes first in the file name. */
export function listUrl(html: string): string {
  const links = [...new Set(html.match(/https:\/\/eleport\.com\/wp-content\/uploads\/\d{4}\/\d\d\/19147587778_ZA_SVA_PRODAJNA_MJESTA_[^"]*\.csv/g))];
  if (links.length !== 1) throw new Error("Eleport: price list not found unambiguously");
  return links[0]!;
}

export function parseEleport(html: string, csv: string): ParsedTariff[] {
  // The page does not name the country next to the prices, so they have to match the Croatian price list.
  const shown = find(pageText(html), new RegExp(
    String.raw`AC do 22 kW Ista cijena s aplikacijom ili bez nje (\d\.\d\d) €/kWh .{0,40}DC\+ do 400 kW Bez registracije Plaćanje karticom, bez korisničkog računa (\d\.\d\d) €/kWh ` +
    String.raw`.{0,40}S ELEPORT APLIKACIJOM Uštedite \d,\d\d €/kWh (\d\.\d\d) €/kWh .{0,300}Cjenik usluga punjenja – sva prodajna mjesta \(CSV\) .{0,200}PDV uključen\.`),
  "Eleport: prices");
  const [header, ...rows] = readCsv(csv);
  if (header!.join(";") !== "naziv_usluge;maloprodajna_cijena;posebni_oblik_prodaje;bazna_cijena") throw new Error("Eleport: columns have changed");
  if (rows.length !== 3) throw new Error("Eleport: number of prices has changed");
  const price = (name: string) => {
    const row = rows.find((r) => r[0] === `${name} (EUR/kWh, s PDV-om)`);
    if (!row) throw new Error(`Eleport: "${name}" not found`);
    return row[1]!;
  };
  const [ac, adhoc, app] = [price("AC punjenje"), price("DC punjenje - ad hoc"), price("DC punjenje - registrirani korisnici")];
  if (shown.join() !== [ac, adhoc, app].join()) throw new Error("Eleport: page and price list state different prices");
  const terms = (dc: string) => ({
    base_fee: null,
    energy: [exact(ac, { current: "AC", power_kw: { up_to: 22 } }), exact(dc, { current: "DC" })],
    blocking_fee: { status: "unknown" as const },
  });
  return [
    tariff({ id: "eleport-app", provider: "eleport", name: "Eleport aplikacija", kind: "registered" }, url, terms(app)),
    tariff({ id: "eleport-adhoc", provider: "eleport", name: "Bez registracije", kind: "adhoc" }, url, terms(adhoc)),
  ];
}

export const eleport: Provider = {
  id: "eleport", name: "Eleport", url,
  load: async (fetchText) => {
    const html = await fetchText(url, "hr");
    return parseEleport(html, await fetchText(listUrl(html), "hr"));
  },
};
