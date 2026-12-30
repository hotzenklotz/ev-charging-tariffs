import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, type Provider } from "../../util.ts";
import { eur, exact, tariff } from "./common.ts";

const url = "https://molplugee.hr/hr/cijene";

export function parseMol(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [after, per_minute] = find(text, new RegExp(
    String.raw`NORMAL \(AC\) do 25 kW nominalne izlazne snage RAPID \(DC\) do 99 kW nominalne izlazne snage ULTRA \(DC\) više ili jednako 100 kW nominalne izlazne snage ` +
    String.raw`CJENIK U SLUČAJU PLAĆANJA PUTEM MOBILNE APLIKACIJE ILI PORTALA Nakon isteka (\d+) minuta, minutna naknada iznosi (\d+\.\d+) EUR/min`),
  "MOL: columns and usage fee");
  const row = (id: string, name: string, kind: ParsedTariff["kind"], label: string) => {
    // Each row starts with its label, which small screens repeat per price.
    const price = String.raw`${label} ?: (\d+\.\d+) EUR/ KWH`;
    const [ac, dc, ultra] = find(text, new RegExp(String.raw`(?<!\p{L})${label} ${price} ${price} ${price}`, "u"), `MOL: "${label}"`);
    return tariff({ id, provider: "mol", name, kind }, url, {
      base_fee: null,
      energy: [
        exact(ac!, { current: "AC", power_kw: { up_to: 25 } }),
        exact(dc!, { current: "DC", power_kw: { below: 100 } }),
        exact(ultra!, { current: "DC", power_kw: { at_least: 100 } }),
      ],
      blocking_fee: { status: "applies", rules: [{ per_minute: eur(per_minute!), after_minutes: Number(after), max: null }] },
      notes: "Paid in the app or on the website. At the till of the fuel station, packages of 10, 20 or 40 kWh are sold at a higher price.",
    });
  };
  return [
    row("mol-registered", "Registrirani korisnik", "registered", "REGISTRIRANI KORISNIK"),
    row("mol-adhoc", "Neregistrirani korisnik", "adhoc", "NEREGISTRIRANI KORISNIK"),
  ];
}

export const mol: Provider = {
  id: "mol", name: "MOL Plugee (Tifon)", url,
  load: async (fetchText) => parseMol(await fetchText(url, "hr")),
};
