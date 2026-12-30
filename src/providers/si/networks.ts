import type { ParsedTariff } from "../../schema.ts";
import { find, germanDate, pageText } from "../../util.ts";
import { eur, exact, provider, tariff } from "./common.ts";

const molUrl = "https://molplugee.si/si/cene";

export function parseMol(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [after, per] = find(text, new RegExp(
    String.raw`NORMAL \(AC\) do 25 kW nazivne izhodne moči RAPID \(DC\) do 99 kW nazivne izhodne moči ULTRA \(DC\) več ali enako 100 kW nazivne izhodne moči ` +
    String.raw`CENE POLNJENJA PREKO APLIKACIJE ALI SPLETNE STRANI Prvih (\d+) minut se zaračuna kot navedeno na ceniku v EUR/kWh, ` +
    String.raw`nadaljna uporaba storitve se zaračuna znesek na ceniku, ki se mu (\d+\.\d+) EUR/min, enota obračuna po \1 min je EUR/min\.`),
  "MOL: columns and usage fee");
  const row = (id: string, name: string, kind: ParsedTariff["kind"], label: string) => {
    // Each row starts with its label, which small screens repeat per price.
    const price = String.raw`${label}: (\d+,\d+) EUR/ KWH`;
    const [ac, dc, ultra] = find(text, new RegExp(String.raw`(?<!\p{L})${label} ${price} ${price} ${price}`, "u"), `MOL: "${label}"`);
    return tariff({ id, provider: "mol", name, kind }, molUrl, {
      base_fee: null,
      energy: [
        exact(ac!, { current: "AC", power_kw: { up_to: 25 } }),
        exact(dc!, { current: "DC", power_kw: { below: 100 } }),
        exact(ultra!, { current: "DC", power_kw: { at_least: 100 } }),
      ],
      blocking_fee: { status: "applies", rules: [{ per_minute: eur(per!), after_minutes: Number(after), max: null }] },
      notes: "Paid in the app or on the website. At the till of the fuel station, packages of 20 or 40 kWh are sold at other prices. The page does not mention VAT.",
    });
  };
  return [
    row("mol-registered", "Registrirani uporabniki", "registered", "REGISTRIRANI UPORABNIKI"),
    row("mol-adhoc", "Neregistrirani uporabniki", "adhoc", "NEREGISTRIRANI UPORABNIKI"),
  ];
}

const enertecUrl = "https://enertec.si/e-mobilnost/mreza-polnilnih-postaj-enertec-e-charge/";

export function parseEnertec(html: string): ParsedTariff[] {
  const power = "Polnjenje na priključkih z nazivno močjo";
  const [slow, fast, ultra, hofer, since] = find(pageText(html), new RegExp(
    String.raw`Cenik polnjenja Storitev Cena glede na količino prenesene energije ${power} do 22 kW (\S+) EUR/kWh ` +
    String.raw`${power} od 22,01 kW do 50 kW (\S+) EUR/kWh ${power} nad 50,01 kW (\S+) EUR/kWh ` +
    String.raw`(?:${power} nad 50,01 kW – lokacije trgovin Hofer – promocija\* (\S+) EUR/kWh )?` +
    String.raw`Opombe: Datum veljavnosti cenika: od (\d\d\.\d\d\.\d{4}) dalje do spremembe ` +
    String.raw`Cenik velja za polnjenje na polnilnih postajah v mreži Enertec E-charge v Sloveniji\. ` +
    String.raw`(?:\*Promocijska cena polnjenja na lokacijah trgovin Hofer velja do preklica\. )?Vse cene so v EUR in vključujejo DDV\.`),
  "Enertec: price table");
  // The page distinguishes by power only, not by AC and DC.
  const above50 = { power_kw: { over: 50 } } as const;
  return [tariff({ id: "enertec-registered", provider: "enertec", name: "Enertec E-charge", kind: "registered" }, enertecUrl, {
    valid_from: germanDate(since!),
    base_fee: null,
    energy: [
      exact(slow!, { power_kw: { up_to: 22 } }),
      exact(fast!, { power_kw: { over: 22, up_to: 50 } }),
      exact(ultra!, above50),
      ...(hofer ? [exact(hofer, { ...above50, location: { id: "hofer", name: "Hofer" } })] : []),
    ],
    blocking_fee: { status: "unknown" },
    notes: "Paid in the app, registration is free. The page announces card terminals and a web app without registration and states no other prices for them." +
      (hofer ? " The price at Hofer stores is a promotion until further notice, charging there is limited to 90 minutes." : ""),
  })];
}

const genIUrl = "https://www.gen-i.si/dom/trajnostne-resitve/e-mobilnost/cenik/redni-cenik-e-polnjenja/";

export function parseGenI(html: string): ParsedTariff[] {
  const net = String.raw`\d+,\d\d`;
  const [since, price, parking, start, hours] = find(pageText(html), new RegExp(
    String.raw`Dostopen je tako odjemalcem GEN-I kot tudi drugim voznikom\. Cenik ponuja ✔ Polnjenje na javnih GEN-I polnilnicah, moči 11 kW \(AC\) .{0,200}?` +
    String.raw`Cenik velja od vključno (\d+\. \d+\. \d{4}) dalje do preklica/spremembe\. Cene Cene brez DDV z 22% DDV ` +
    String.raw`Cena električne energije \(€/kWh\) ${net} (\d+,\d\d) Parkirnina \(€/min\)\* ${net} (\d+,\d\d) Pristojbina \(€/sejo\) ${net} (\d+,\d\d) ` +
    String.raw`\*Parkirnina se začne obračunavati po preteku prvih (\d+) ur parkiranja\.`),
  "GEN-I: price table");
  return [tariff({ id: "gen-i-registered", provider: "gen-i", name: "Redni cenik E-polnjenja", kind: "registered" }, genIUrl, {
    valid_from: germanDate(since!),
    base_fee: null,
    energy: [exact(price!, { current: "AC", session_fee: eur(start!) })],
    blocking_fee: { status: "applies", rules: [{ per_minute: eur(parking!), after_minutes: Number(hours) * 60, max: null }] },
    notes: "Open to all drivers, not only customers of GEN-I. GEN-I's own stations have 11 kW.",
  })];
}

export const mol = provider("mol", "MOL Plugee", [molUrl], (html) => parseMol(html!));
export const enertec = provider("enertec", "Enertec E-charge", [enertecUrl], (html) => parseEnertec(html!));
export const genI = provider("gen-i", "GEN-I", [genIUrl], (html) => parseGenI(html!));
