import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { parseAmount, parsePrice, squash, type Provider } from "../../util.ts";

const url = "https://www.shell.de/laden/ladetarife-fuer-ihr-elektroauto.html";
// The page is rendered from this data file.
const dataUrl = "https://www.shell.de/laden/ladetarife-fuer-ihr-elektroauto.model.json";

const strings = (node: unknown): string[] =>
  typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(strings) : [];

export function parseShell(json: string): ParsedTariff[] {
  const texts = strings(JSON.parse(json)).map((html) => squash(cheerio.load(html).root().text()));
  const one = (what: string, pattern: RegExp) => {
    const found = texts.flatMap((t) => t.match(pattern) ?? []);
    if (found.length < 1 || !found[1]) throw new Error(`Shell: ${what} not found`);
    return found;
  };
  const source = { url, method: "scraped" as const };
  const sessionFee = one("transaction fee", /Pro Ladevorgang fällt eine Transaktionsgebühr i\.H\.v\. (\d+,\d+ ?€) an/);

  const tariff = (id: string, name: string, heading: RegExp): ParsedTariff => {
    const blocks = texts.filter((t) => heading.test(t) && t.includes("Shell Recharge Ladestationen"));
    // Everything after "Andere Betreiber" is roaming.
    const m = blocks[0]?.match(/^(.*?)Shell Recharge Ladestationen DC: (.+?) Blockiergebühr: (\d+,\d+ €) \/ Min(?:ute)? nach (\d+) min AC: (.+?) Andere Betreiber/i);
    if (blocks.length !== 1 || !m) throw new Error(`Shell: tariff "${name}" not readable`);
    const fee = m[1]!.match(/Monatliche Gebühr: (\d+,\d+ €)/)?.[1];
    if (!fee && !m[1]!.includes("Ohne monatliche Gebühr")) throw new Error(`Shell: base fee of "${name}" not found`);
    // According to ADAC, the transaction fee only applies to Basic.
    const session = fee ? {} : { session_fee: parseAmount(sessionFee[1]!) };
    return {
      id, provider: "shell", name, kind: fee ? "subscription" : "registered",
      versions: [{
        valid_from: null,
        base_fee: fee ? { amount: parseAmount(fee), per: "month" } : null,
        energy: [{ ...parsePrice(m[5]!), current: "AC", ...session }, { ...parsePrice(m[2]!), current: "DC", ...session }],
        blocking_fee: {
          status: "possible", rules: [{ current: "DC", per_minute: parseAmount(m[3]!), after_minutes: Number(m[4]), max: null }],
        },
        source,
      }],
    };
  };
  return [
    tariff("shell-basic", "Basic", /^Shell Recharge Basic /),
    tariff("shell-e-deal", "e-Deal", /^Shell Recharge e-Deal /),
    {
      id: "shell-adhoc", provider: "shell", name: "Ad hoc", kind: "adhoc",
      versions: [{
        valid_from: null, base_fee: null, energy: [], blocking_fee: { status: "unknown" }, source,
        notes: "Dynamic prices that can change hourly, shown in the app and at the station.",
      }],
    },
  ];
}

export const shell: Provider = {
  id: "shell", name: "Shell Recharge", url,
  load: async (fetchText) => parseShell(await fetchText(dataUrl)),
};
