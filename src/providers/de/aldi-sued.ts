import type { ParsedTariff } from "../../schema.ts";
import { AC, DC_FROM_150, parseAmount, type Provider } from "../../util.ts";

const url = "https://www.e-ladestation.aldi-sued.de/";

/** The page is a JavaScript app that contains its texts, including the prices, in the script itself. */
export const scriptUrl = (html: string): string => {
  const src = html.match(/<script src="(main-\w+\.js)"/)?.[1];
  if (!src) throw new Error("ALDI SÜD: script not found");
  return new URL(src, url).href;
};

export function parseAldiSued(script: string): ParsedTariff[] {
  // Between the parts of a sentence there is rendering code such as: "),f(178,"strong"),h(179,"
  const code = String.raw`.{0,60}?"`;
  const price = String.raw`${code}(\d+ Cent) pro Kilowattstunde"`;
  const m = script.match(new RegExp(
    `Preise beim Bezahlen mit Girocard und Kreditkarten: An unseren Normal-Ladestationen mit max\\. 22 Kilowatt Leistung liegt der Preis bei ${price}` +
    `.{0,30}\\. An unseren Schnell-Ladestationen mit maximal 50 Kilowatt Nennleistung kostet der Strom ${price}` +
    `.{0,30}\\. An unseren Ultraschnell-Ladestationen mit mindestens 150 Kilowatt Nennleistung liegt der Preis bei ${price}`));
  if (!m) throw new Error("ALDI SÜD: prices not found");
  return [{
    id: "aldi-sued", provider: "aldi-sued", name: "ALDI SÜD", kind: "adhoc",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [
        { price: parseAmount(m[1]!), precision: "exact", ...AC },
        { price: parseAmount(m[2]!), precision: "exact", current: "DC", power_kw: { up_to: 50 } },
        { price: parseAmount(m[3]!), precision: "exact", ...DC_FROM_150 },
      ],
      blocking_fee: { status: "unknown" },
      source: { url, method: "scraped" },
      notes: "The price depends on the station: AC at a station with 150 kW or more costs as much as DC there.",
    }],
  }];
}

export const aldiSued: Provider = {
  id: "aldi-sued", name: "ALDI SÜD", url,
  load: async (fetchText) => parseAldiSued(await fetchText(scriptUrl(await fetchText(url)))),
};
