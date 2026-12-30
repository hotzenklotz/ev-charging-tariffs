import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, squash, type Provider } from "../../util.ts";
import { AC, DC, EURO, exact, find, KWH, monthly, tariff, unknown } from "./common.ts";

const url = "https://www.shell.at/laden/ladetarife-fuer-ihr-elektroauto.html";
const dealUrl = "https://www.shell.at/laden/shell-recharge-e-deal-e-auto-gnstiger-laden.html";
/** Both pages are rendered from a data file. */
const dataUrl = (page: string) => page.replace(/\.html$/, ".model.json");

const strings = (node: unknown): string[] =>
  typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(strings) : [];

function block(json: string, pattern: string, what: string): string[] {
  const found = strings(JSON.parse(json)).map((html) => squash(cheerio.load(html).root().text())).filter((t) => new RegExp(pattern).test(t));
  if (new Set(found).size !== 1) throw new Error(`Shell: ${what} not found unambiguously`);
  return find(found[0]!, pattern, `Shell: ${what}`);
}

export function parseShell(json: string, dealJson: string): ParsedTariff[] {
  const [ac, dc, session] = block(json,
    `^Shell Recharge Basic _+ Shell Recharge Ladestationen AC: ${KWH} DC: ${KWH} Andere Betreiber .*Transaktionsgebühr ?3 ?: ${EURO} ?/ Ladevorgang$`, "tariff Basic");
  const [adhocAc, adhocDc] = block(json, `^Shell Recharge Ladestationen mit QR-Code oder Zahlungsterminal AC: ${KWH} DC: ${KWH}$`, "ad hoc price");
  const [dealAc, dealDc, base] = block(dealJson,
    `^Shell Recharge e-Deal _+ Shell Recharge Ladestationen AC ${KWH} DC ${KWH} _+ ${EURO} / Monat Monatlich kündbar Keine Transaktionsgebühr$`, "tariff e-Deal");
  const [limit] = block(dealJson, String.raw`^Alle aufgeführten Preise verstehen sich inkl\. 20 % MwSt\. .*Das Abonnement gilt für bis zu (\d+ kWh) pro Monat, ist für private Nutzung`, "limit of e-Deal");
  const session_fee = parseAmount(session!);
  return [
    tariff({ id: "shell-adhoc", provider: "shell", name: "Ad hoc", kind: "adhoc" }, url,
      { base_fee: null, energy: [exact(adhocAc!, AC), exact(adhocDc!, DC)], blocking_fee: unknown }),
    tariff({ id: "shell-basic", provider: "shell", name: "Shell Recharge Basic", kind: "registered" }, url,
      { base_fee: null, energy: [exact(ac!, { ...AC, session_fee }), exact(dc!, { ...DC, session_fee })], blocking_fee: unknown }),
    tariff({ id: "shell-e-deal", provider: "shell", name: "Shell Recharge e-Deal", kind: "subscription" }, dealUrl, {
      base_fee: monthly(base!), energy: [exact(dealAc!, AC), exact(dealDc!, DC)], blocking_fee: unknown,
      notes: `For private use, up to ${limit} per month.`,
    }),
  ];
}

export const shell: Provider = {
  id: "shell", name: "Shell Recharge", url,
  load: async (fetchText) => parseShell(await fetchText(dataUrl(url)), await fetchText(dataUrl(dealUrl))),
};
