import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { squash, type Provider } from "../../util.ts";
import { chf, chfPrice, find, tariff } from "./common.ts";

const url = "https://www.shell.ch/de_ch/laden/ladetarife-fuer-ihr-elektroauto.html";
// The page is rendered from this data file.
const dataUrl = "https://www.shell.ch/de_ch/laden/ladetarife-fuer-ihr-elektroauto.model.json";

const strings = (node: unknown): string[] =>
  typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(strings) : [];

export function parseShell(json: string): ParsedTariff[] {
  const texts = strings(JSON.parse(json)).map((html) => squash(cheerio.load(html.replace(/<[^>]+>/g, " ")).root().text()));
  if (!texts.some((t) => t.includes("Alle aufgeführten Preise verstehen sich inkl. 8,1% MwSt."))) throw new Error("Shell: VAT statement not found");

  const parse = (id: string, name: string, kind: ParsedTariff["kind"], heading: string, notes?: string) => {
    const blocks = texts.filter((t) => t.startsWith(heading));
    if (blocks.length !== 1) throw new Error(`Shell: "${heading}" not found unambiguously`);
    const [slow, fast, perMinute, minute, kw, rest] = find(blocks[0]!,
      /^[^≤]*≤ 22 kW (ab CHF \d+\.\d+ \/ kWh) > 22 kW (ab CHF \d+\.\d+ \/ kWh) Blockiergebühr: (CHF \d+\.\d+) \/ Min\. ab (\d+)\. Lademinute an (\d+)\+ kW-Ladestationen(.*)$/,
      `Shell: prices of "${heading}"`);
    const fee = rest!.match(/(CHF \d+\.\d+) \/ Monat/)?.[1];
    if (!fee !== (kind !== "subscription")) throw new Error(`Shell: unexpected base fee of "${heading}"`);
    return tariff({ id, provider: "shell", name, kind }, url, {
      base_fee: fee ? { amount: chf(fee), per: "month" } : null,
      energy: [{ ...chfPrice(slow!), power_kw: { up_to: 22 } }, { ...chfPrice(fast!), power_kw: { over: 22 } }],
      blocking_fee: { status: "applies", rules: [
        { power_kw: { at_least: Number(kw) }, per_minute: chf(perMinute!), after_minutes: Number(minute) - 1, max: null },
      ] },
      ...(notes ? { notes } : {}),
    });
  };
  const [limit] = find(texts.join(" "), /Das Abonnement gilt für bis zu (\d+ kWh) pro Monat/, "Shell: limit of the subscription");
  return [
    parse("shell-adhoc", "Ohne App", "adhoc", "Ohne App QR-Code oder Zahlungsterminal"),
    parse("shell-basic", "Shell App & Ladekarte", "registered", "Mit Shell App & Ladekarte Ohne Abonnement"),
    parse("shell-e-deal", "Shell Recharge e-Deal", "subscription", "Mit Shell App & Ladekarte Shell Recharge e-Deal", `Up to ${limit} per month.`),
  ];
}

export const shell: Provider = {
  id: "shell", name: "Shell Recharge", url,
  load: async (fetchText) => parseShell(await fetchText(dataUrl)),
};
