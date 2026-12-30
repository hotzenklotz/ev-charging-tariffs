import { pageText, parseAmount, type Provider } from "../../util.ts";
import type { ParsedTariff } from "../../schema.ts";

const url = "https://www.shell.nl/elektrisch-opladen/Tarieven.html";
// The page is rendered from this data file.
const dataUrl = "https://www.shell.nl/elektrisch-opladen/Tarieven.model.json";

const strings = (node: unknown): string[] =>
  typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(strings) : [];

export function parseShell(json: string): ParsedTariff[] {
  const texts = strings(JSON.parse(json)).map(pageText);
  const tariff = (id: string, name: string, fee: string): ParsedTariff => {
    const blocks = texts.filter((t) => t.startsWith(`Shell Recharge ${name} `));
    // Everything after "Laden bij andere aanbieders" is roaming, except the transaction fee.
    const m = blocks[0]?.match(new RegExp(
      String.raw`^Shell Recharge ${name} ${fee} _+ Laden bij Shell Recharge Snelladen (€ \d+,\d+ per kWh) Laden bij andere aanbieders .*Goed om te weten .*?(€ \d+,\d+) transactiekosten per laadsessie`));
    if (blocks.length !== 1 || !m) throw new Error(`Shell: tariff "${name}" not readable`);
    const [price, session] = m.slice(-2);
    return {
      id, provider: "shell", name: `Shell Recharge ${name}`, kind: m.length > 3 ? "subscription" : "registered",
      versions: [{
        valid_from: null,
        base_fee: m.length > 3 ? { amount: parseAmount(m[1]!), per: "month" } : null,
        energy: [{ price: parseAmount(price!), precision: "exact", current: "DC", session_fee: parseAmount(session!) }],
        blocking_fee: { status: "unknown" },
        source: { url, method: "scraped" },
        notes: "Some charge points have a blocking fee that differs per charge point and is shown in the app. "
          + "The ad hoc price is only shown on the payment terminal.",
      }],
    };
  };
  return [
    tariff("shell-basic", "Basic", "Geen maandelijkse kosten"),
    tariff("shell-premium", "Premium", String.raw`(€ \d+,\d+) per maand`),
  ];
}

export const shell: Provider = {
  id: "shell", name: "Shell Recharge", url,
  load: async (fetchText) => parseShell(await fetchText(dataUrl, "nl")),
};
