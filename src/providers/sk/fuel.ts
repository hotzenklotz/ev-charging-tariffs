import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, squash } from "../../util.ts";
import { eur, exact, simple, tariff } from "./common.ts";

/** Fuel station chains */

const omvUrl = "https://www.omv.sk/sk/mobilita/omv-emotion/cennik-omv-emotion";

export function parseOmv(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [rows, slowKw, per_minute, after] = find(text, new RegExp(
    String.raw`Aktuálny cenník\* Program DC Destination On the go Poplatok Platba (.{0,400}?) \* Vysvetlenie cenových hladín: .{0,900}?` +
    String.raw`DC - Označuje lokality, kde sú umiestnené nabíjacie stanice s výkonom do (\d+) ?kW\. ` +
    String.raw`Blokovací poplatok (\d+,\d+) €/minútu, sa účtuje po (\d+) minútach na všetkých našich nabíjacích staniciach\. Ceny produktov sú vrátane DPH`),
  "OMV: price table");
  return ([["Flow", "flow", "eMotion aplikácia"], ["Boost", "boost", "eMotion aplikácia"], ["Start", "adhoc", "Platobný terminál"]] as const).map(([short, id, payment]) => {
    const name = `eMotion ${short}`;
    const [dc, destination, onTheGo, fee] = find(rows!, new RegExp(
      String.raw`${name} (\d+,\d+) EUR/kWh (\d+,\d+) EUR/kWh (\d+,\d+) EUR/kWh (Bez poplatku|\d+,\d+ EUR/mesiac) ${payment}`), `OMV: ${name}`);
    const amount = fee === "Bez poplatku" ? null : eur(fee!.replace(" EUR/mesiac", ""));
    const kind = id === "adhoc" ? "adhoc" : amount ? "subscription" : "registered";
    return tariff({ id: `omv-${id}`, provider: "omv", name, kind }, omvUrl, {
      base_fee: amount ? { amount, per: "month" } : null,
      energy: [
        exact(dc!, { current: "DC", power_kw: { up_to: Number(slowKw) } }),
        { price: eur(destination!), price_max: eur(onTheGo!), precision: "range", current: "DC", power_kw: { over: Number(slowKw) } },
      ],
      blocking_fee: { status: "applies", rules: [{ per_minute: eur(per_minute!), after_minutes: Number(after), max: null }] },
      notes: `Above ${slowKw} kW: ${eur(destination!)} € at "Destination" locations such as BILLA, ${eur(onTheGo!)} € at "On the go" locations (OMV fuel stations and motorway rest areas).`,
    });
  });
}

const molUrl = "https://molplugee.sk/sk/cena";

export function parseMol(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [after, per_minute] = find(text, new RegExp(
    String.raw`NORMAL \(AC\) AŽ DO 25 KW RAPID \(DC\) AŽ DO 99 KW ULTRA \(DC\) 100 KW A VIAC TÁTO CENA PLATÍ, AK NABÍJATE POMOCOU APLIKÁCIE ALEBO PORTÁLU PRE VODIČOV ` +
    String.raw`V prvých (\d+) minútach je spoplatnená iba spotreba elektrickej energie \(kWh\) a po tomto čase je aplikovaný aj poplatok za používanie za každú začatú minútu (\d+,\d+) euro/min\.`),
  "MOL: columns and usage fee");
  const row = (id: string, name: string, kind: ParsedTariff["kind"], label: string) => {
    // Each row starts with its label, which small screens repeat per price.
    const [ac, dc, ultra] = find(text, new RegExp(
      String.raw`(?<!\p{L})${label} ${label}: (\d+,\d+) euro/ KWH ${label}: (\d+,\d+) euro/ KWH ${label}: (\d+,\d+) euro/ KWH`, "u"), `MOL: "${label}"`);
    return tariff({ id, provider: "mol", name, kind }, molUrl, {
      base_fee: null,
      energy: [
        exact(ac!, { current: "AC", power_kw: { up_to: 25 } }),
        exact(dc!, { current: "DC", power_kw: { below: 100 } }),
        exact(ultra!, { current: "DC", power_kw: { at_least: 100 } }),
      ],
      blocking_fee: { status: "applies", rules: [{ per_minute: eur(per_minute!), after_minutes: Number(after), max: null }] },
      notes: "Paid in the app or on the website. At the till of the fuel station, packages of 20 or 40 kWh are sold at a higher price.",
    });
  };
  return [
    row("mol-registered", "Registrovaný používateľ", "registered", "REGISTROVANÝ POUŽÍVATEĽ"),
    row("mol-adhoc", "Neregistrovaný používateľ", "adhoc", "NEREGISTROVANÝ POUŽÍVATEĽ"),
  ];
}

const shellUrl = "https://www.shell.sk/nabijanie/cennik.html";
// The page is rendered from this data file.
const shellDataUrl = "https://www.shell.sk/nabijanie/cennik.model.json";

const strings = (node: unknown): string[] =>
  typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(strings) : [];

export function parseShell(json: string): ParsedTariff[] {
  const tables = strings(JSON.parse(json)).filter((s) => s.includes("<table") && s.includes("Lokalita Shell Recharge"));
  if (tables.length !== 1) throw new Error("Shell: price table not found");
  const $ = cheerio.load(tables[0]!);
  const [head, ...rows] = $("tr").toArray().map((tr) => $(tr).find("th,td").toArray().map((c) => squash($(c).text())));
  const [power, price] = ["Výkon nabíjacích stojanov v kW až", "Cena za kWh vrátane DPH"].map((label) => head!.indexOf(label));
  if (power! < 0 || price! < 0 || !rows.length) throw new Error("Shell: columns not found");
  if (rows.some((r) => !(Number(r[power!]) >= 50))) throw new Error("Shell: location without fast charging");
  const prices = rows.map((r) => eur(find(r[price!] ?? "", /^(\d+,\d+) €$/, `Shell: price of ${r[0]}`)[0]!));
  const [low, high] = [Math.min(...prices), Math.max(...prices)];
  return [tariff({ id: "shell-adhoc", provider: "shell", name: "Ad hoc", kind: "adhoc" }, shellUrl, {
    base_fee: null,
    energy: [{ price: low, ...(low === high ? { precision: "exact" } : { price_max: high, precision: "range" }), current: "DC" }],
    blocking_fee: { status: "unknown" },
    notes: `The page states the price per location, ${low === high ? "it is the same at all" : "it differs between the"} ${rows.length} of them.`,
  })];
}

export const omv = simple("omv", "OMV eMotion", omvUrl, parseOmv);
export const mol = simple("mol", "MOL Plugee (Slovnaft)", molUrl, parseMol);
export const shell = simple("shell", "Shell Recharge", shellUrl, parseShell, shellDataUrl);
