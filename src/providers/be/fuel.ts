import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount, squash } from "../../util.ts";
import { find, simple, tariff } from "./common.ts";

/** Fuel stations */

const shellUrl = "https://www.shell.be/nl_be/elektrisch-opladen/tarieven-shell-recharge.html";
// The page is rendered from this data file.
const shellDataUrl = shellUrl.replace(/html$/, "model.json");

const strings = (node: unknown): string[] =>
  typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(strings) : [];

export function parseShell(json: string): ParsedTariff[] {
  const tables = strings(JSON.parse(json)).filter((s) => s.includes("<table")).map((s) => squash(cheerio.load(s.replace(/</g, " <")).root().text()));
  if (tables.length !== 1) throw new Error("Shell: price table not found unambiguously");
  // Everything after "Roamingnetwerk" is about the stations of others.
  const [over, card, bank] = find(tables[0]!,
    /^Type laadpunt Prijs met Shell Recharge-laadpas \* Shell Recharge-netwerk Snelladers \(> (\d+) kW\) (€[\d,]+\/kWh) \((€[\d,]+\/kWh) met betaalkaart\) .*Roamingnetwerk/,
    "Shell: prices");
  const [session] = find(tables[0]!, /Voor elke laadsessie met een laadpas betaal je (€ [\d,]+) transactiekosten\./, "Shell: transaction fee");
  const rule = { precision: "exact", current: "DC", power_kw: { over: Number(over) } } as const;
  const notes = "Own fast chargers only. Prices of Community by Shell Recharge (7-22 kW) vary and are shown in the app. " +
    "Some charge points have a blocking fee, the amount is only shown in the app.";
  return [
    tariff({ id: "shell-card", provider: "shell", name: "Shell Recharge-laadpas", kind: "registered" }, shellUrl, {
      base_fee: null, energy: [{ price: parseAmount(card!), ...rule, session_fee: parseAmount(session!) }], blocking_fee: { status: "unknown" }, notes,
    }),
    tariff({ id: "shell-adhoc", provider: "shell", name: "Betaalkaart", kind: "adhoc" }, shellUrl, {
      base_fee: null, energy: [{ price: parseAmount(bank!), ...rule }], blocking_fee: { status: "unknown" }, notes,
    }),
  ];
}

const q8Url = "https://www.q8.be/en/electric-charging/q8-electric-pricing";

export function parseQ8(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [price] = find(text,
    /At our \d+ Q8 electric charging stations, you pay (\d+) cents per kWh \(incl\. VAT\) with your Q8 electric charging card, the Q8 app and your bank card and \d+ cents\/kWh \(incl\. VAT\) in Luxembourg/,
    "Q8: price");
  find(text, /(your bank card you pay at Q8 electric and Tango electric charge points only for each kWh you charge and no other costs)/, "Q8: statement on other costs");
  return [tariff({ id: "q8-adhoc", provider: "q8", name: "Q8 electric", kind: "adhoc" }, q8Url, {
    base_fee: null,
    energy: [{ price: parseAmount(`${price} Cent`), precision: "exact" }],
    blocking_fee: { status: "none" },
    notes: "Same price with bank card, Q8 app and Q8 electric charging card.",
  })];
}

export const shell = simple("shell", "Shell Recharge", shellUrl, parseShell, shellDataUrl);
export const q8 = simple("q8", "Q8 electric", q8Url, parseQ8);
