import type { FeeRule, ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount, type Provider } from "../../util.ts";

const url = "https://qwello.nl/tarieven";

export function parseQwello(html: string): ParsedTariff[] {
  const price = String.raw`Tarief per kWh: (€ \d+,\d+) Connectietarief per uur: (€ \d+,\d+)`;
  const m = pageText(html).match(new RegExp(
    String.raw`Aan de meeste Qwello-laadpalen betaal je hetzelfde tarief\. .{0,90}Deze tarieven zijn inclusief btw\. ` +
    String.raw`Regulier laden \(AC\) ${price} Snelladen \(DC\) ${price} Afwijkende tarieven`));
  if (!m) throw new Error("Qwello: prices not found");
  // Charged per hour from the start of the session until the cable is unplugged
  const connection = (current: "AC" | "DC", perHour: string): FeeRule =>
    ({ current, per_minute: Math.round(parseAmount(perHour) / 60 * 1e5) / 1e5, after_minutes: 0, max: null });
  return [{
    id: "qwello-adhoc", provider: "qwello", name: "Qwello laadtarief", kind: "adhoc",
    versions: [{
      valid_from: null,
      base_fee: null,
      energy: [
        { price: parseAmount(m[1]!), precision: "exact", current: "AC" },
        { price: parseAmount(m[3]!), precision: "exact", current: "DC" },
      ],
      blocking_fee: { status: "applies", rules: [connection("AC", m[2]!), connection("DC", m[4]!)] },
      source: { url, method: "scraped" },
      notes: "Standard price at most stations, some have a different one, e.g. due to agreements with the municipality. "
        + "The blocking fee is a connection fee per hour for the whole session.",
    }],
  }];
}

export const qwello: Provider = {
  id: "qwello", name: "Qwello", url,
  load: async (fetchText) => parseQwello(await fetchText(url, "nl")),
};
