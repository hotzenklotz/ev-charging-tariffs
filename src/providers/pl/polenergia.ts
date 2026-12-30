import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { pageText, squash, type Provider } from "../../util.ts";
import { exact, find, pln, tariff } from "./common.ts";

const url = "https://polenergia-emobility.pl/siec-ogolnodostepnych-stacji-ladowania/";

/** The price table is an SVG with real text, whose rows and columns only follow from the coordinates. */
export function parsePolenergia(html: string): ParsedTariff[] {
  const page = pageText(html);
  find(page, /(Cennik \[zł\/kWh\] Ceny brutto)/, "Polenergia: unit and VAT");
  const [motorway] = find(page, /Cennik ładowania wzdłuż Autostrady Wielkopolskiej A2 DC: (\d,\d\d zł)\/kWh/, "Polenergia: price along the A2");

  const $ = cheerio.load(html);
  const texts = $(".pricelist-image svg text").toArray().map((el) => {
    const [x, y] = find($(el).attr("transform") ?? "", /^translate\((\d+(?:\.\d+)?) (\d+(?:\.\d+)?)\)$/, "Polenergia: position").map(Number);
    return { text: squash($(el).text()), x: x!, y: y! };
  });
  const labels = (text: string, count: number) => {
    const found = texts.filter((t) => t.text === text).sort((a, b) => a.x - b.x);
    if (found.length !== count) throw new Error(`Polenergia: "${text}" found ${found.length} times`);
    return found;
  };
  // Registered users pay with the app (first column), others with app or terminal (second column).
  const [registered, guest] = labels("Aplikacja mobilna", 2);
  const [terminal] = labels("Terminal płatniczy", 1);
  const columns = [[registered!.x, registered!.x + 100], [guest!.x, terminal!.x + 100]] as const;
  if (columns[0][1] >= columns[1][0]) throw new Error("Polenergia: columns overlap");
  const [power] = labels("90-400 kW", 1), [acRow] = labels("AC", 1), [dcRow] = labels("DC", 1);
  if (Math.abs(power!.y - dcRow!.y) > 40) throw new Error("Polenergia: power does not belong to DC");

  const prices = texts.filter((t) => t.text.endsWith("zł"));
  if (prices.length !== 4) throw new Error(`Polenergia: ${prices.length} instead of 4 prices`);
  const price = (row: { y: number }, [from, to]: readonly [number, number]) => {
    const found = prices.filter((t) => Math.abs(t.y - row.y) < 40 && t.x >= from && t.x <= to);
    if (found.length !== 1) throw new Error("Polenergia: price not found unambiguously");
    return found[0]!.text;
  };
  const DC = { current: "DC", power_kw: { at_least: 90, up_to: 400 } } as const;
  const blocking_fee = { status: "unknown" as const };
  const notes = `DC costs ${motorway}/kWh along the A2 motorway (Autostrada Wielkopolska).`;
  const [app, adhoc] = columns.map((c) => ({ ac: price(acRow!, c), dc: price(dcRow!, c) }));
  if (pln(motorway!) <= pln(app!.dc)) throw new Error("Polenergia: A2 is no longer more expensive");
  return [
    tariff({ id: "polenergia-app", provider: "polenergia", name: "Zarejestrowany użytkownik", kind: "registered" }, url,
      [{ base_fee: null, energy: [exact(app!.ac, { current: "AC" }), { ...exact(app!.dc, DC), precision: "from" }], blocking_fee, notes }]),
    tariff({ id: "polenergia-adhoc", provider: "polenergia", name: "Ładowanie bez rejestracji", kind: "adhoc" }, url,
      [{ base_fee: null, energy: [exact(adhoc!.ac, { current: "AC" }), exact(adhoc!.dc, DC)], blocking_fee,
        notes: "The page does not say whether the separate price along the A2 motorway also applies without registration." }]),
  ];
}

export const polenergia: Provider = {
  id: "polenergia", name: "Polenergia eMobility", url,
  load: async (fetchText) => parsePolenergia(await fetchText(url, "pl")),
};
