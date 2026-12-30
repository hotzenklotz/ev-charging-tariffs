import * as cheerio from "cheerio";
import { z } from "zod";
import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, squash, type Provider } from "../../util.ts";
import { tariff, type Energy } from "./common.ts";

const url = "https://chargespot.gr/times-fortisis/";
// The page only shows the price table with JavaScript, it comes from this data file.
const dataUrl = "https://chargespot.gr/page-data/times-fortisis/page-data.json";

const Page = z.object({ result: z.object({ data: z.object({ prismicSimplePage: z.object({ data: z.object({
  code: z.object({ text: z.string() }),
}) }) }) }) });

function power(label: string): Pick<Energy, "current" | "power_kw"> {
  if (label === "AC") return { current: "AC" };
  const [below, from, to, above] = find(label, /^DC (?:<=(\d+)|(\d+)-(\d+)|>=(\d+))kW$/, `Chargespot: power class "${label}"`);
  return { current: "DC", power_kw: below ? { up_to: Number(below) } : above ? { at_least: Number(above) } : { at_least: Number(from), up_to: Number(to) } };
}

export function parseChargespot(json: string): ParsedTariff[] {
  const html = Page.parse(JSON.parse(json)).result.data.prismicSimplePage.data.code.text;
  const text = pageText(html);
  find(text, /(Οι τιμές είναι εκφρασμένες σε €\/kWh, συμπεριλαμβανομένου ΦΠΑ)/, "Chargespot: VAT");
  const [day, month, year] = find(text, /Ανανεωμένες τιμές φόρτισης από (\d\d)\/(\d\d)\/(\d{4})/, "Chargespot: effective date");

  const $ = cheerio.load(html);
  const [header, ...rows] = $("tr").toArray().map((tr) => $(tr).children().toArray().map((cell) => squash($(cell).text())));
  if (header?.join("|") !== "|Εγγεγραμμένοι Χρήστες(€/kWh)|Μη Εγγεγραμμένοι Χρήστες(€/kWh)" || rows.length < 2 || rows.some((r) => r.length !== 3))
    throw new Error("Chargespot: price table has an unknown format");
  const terms = (column: number) => ({
    valid_from: `${year}-${month}-${day}`,
    energy: rows.map((r): Energy => ({ price: parseAmount(`${r[column]} €`), precision: "exact", ...power(r[0]!) })),
  });
  return [
    tariff({ id: "chargespot-registered", provider: "chargespot", name: "Εγγεγραμμένοι Χρήστες", kind: "registered" }, url, terms(1)),
    tariff({ id: "chargespot-adhoc", provider: "chargespot", name: "Μη Εγγεγραμμένοι Χρήστες", kind: "adhoc" }, url, terms(2)),
  ];
}

export const chargespot: Provider = {
  id: "chargespot", name: "Chargespot (Protergia)", url,
  load: async (fetchText) => parseChargespot(await fetchText(dataUrl, "el")),
};
