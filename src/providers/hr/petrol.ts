import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, squash, type Provider } from "../../util.ts";
import { croatianDate, eur, exact, tariff } from "./common.ts";

const url = "https://www.petrol.hr/mobilnost/privatni-korisnici/javne-elektricne-punionice/cjenik-punjenja";

const COLUMNS = ["do 22 kW", "od 22,01 kW do 50 kW", "iznad 50,01 kW"].map((c) => `Punjenje na priključcima nazivne snage ${c}`);
const POWER = [{ up_to: 22 }, { over: 22, up_to: 50 }, { over: 50 }];

export function parsePetrol(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  // The other tables on the page are for roaming and for packages.
  const tables = $("table").filter((_, el) => squash($(el).text()).includes("Registrirani korisnici i vlasnici Petrol platnih kartica"));
  if (tables.length !== 1) throw new Error("Petrol: price table not found unambiguously");
  const rows = tables.find("tr").toArray()
    .map((tr) => $(tr).find("th,td").toArray().map((c) => pageText($.html($(c).contents()))))
    .filter((r) => r.length);
  if (rows[0]!.join("|") !== ["", ...COLUMNS].join("|")) throw new Error("Petrol: columns have changed");
  const row = (label: string, pattern: RegExp) => {
    const cells = rows.find((r) => r[0] === label)?.slice(1);
    if (cells?.length !== 3) throw new Error(`Petrol: "${label}" not found`);
    return cells.map((c) => find(c, pattern, `Petrol: "${label}"`));
  };

  const text = pageText(html);
  const [from] = find(text,
    /ako vozilo još nije napunjeno do kraja, a proteklo je određeno vrijeme punjenja\. \* Datum valjanosti cjenika: Od (\d+\. \p{L}+ \d{4})\. do daljnjeg obavijesti\./u,
    "Petrol: effective date");
  find(text, /(\* Sve su cijene izražene u eurima i uključuju PDV\.)/, "Petrol: VAT statement");

  const after = row("Nakon određenog vremena punjenja aktivirat će se dodatna tarifa*", /^(\d+) min$/);
  const hours = row("Vremenski period aktiviranja dodatne tarife", /^(?:24\/7|(\d{1,2}:\d\d) - (\d{1,2}:\d\d))$/);
  const fee = row("Cijena dodatne tarife za svaku sljedeću minutu nakon aktivacije dodatne tarife", /^(\d+,\d+) €\/min Trenutna cijena /);
  const terms = (label: string, notes: string) => ({
    valid_from: croatianDate(from!),
    base_fee: null,
    energy: row(label, /^(\d+,\d+) €\/kWh Trenutna cijena /).map(([price], i) => exact(price!, { power_kw: POWER[i]! })),
    blocking_fee: { status: "applies" as const, rules: POWER.map((power_kw, i) => {
      const [start, end] = hours[i]!;
      return {
        power_kw, per_minute: eur(fee[i]![0]!), after_minutes: Number(after[i]![0]), max: null,
        ...(start && end ? { time: { from: start.padStart(5, "0"), to: end.padStart(5, "0") } } : {}),
      };
    }) },
    notes: `${notes}The fee per minute also applies while the car is still charging. Petrol lists a few locations with other prices in a separate document.`,
  });
  return [
    tariff({ id: "petrol-registered", provider: "petrol", name: "Registrirani korisnici i vlasnici Petrol platnih kartica", kind: "registered" }, url,
      terms("Registrirani korisnici i vlasnici Petrol platnih kartica", "")),
    tariff({ id: "petrol-adhoc", provider: "petrol", name: "Anonimni korisnici", kind: "adhoc" }, url,
      terms("Anonimni korisnici / Povremeno terećenje / Terminal za e-plaćanje / Web aplikacija",
        "At the till of the fuel station, Petrol sells packages of 20, 30 or 40 kWh. ")),
  ];
}

export const petrol: Provider = {
  id: "petrol", name: "Petrol", url,
  load: async (fetchText) => parsePetrol(await fetchText(url, "hr")),
};
