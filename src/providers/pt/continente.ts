import type { ParsedTariff } from "../../schema.ts";
import { AC, addDays, find, NeedsReview, pageText, parseAmount, type Provider } from "../../util.ts";
import { portugueseDate, tariff } from "./common.ts";

/** Continente's own website rejects bots. PlugNow checks the prices on it about once a month and states the date. */
const url = "https://plugnow.pt/continente-plug-charge-precos/";

export function parseContinente(html: string, today: string): ParsedTariff[] {
  const text = pageText(html);
  const [checked] = find(text, /Preços e condições verificados na página oficial a (\d+ de \p{L}+ de \d{4})/u, "Continente: date");
  if (today > addDays(portugueseDate(checked!), 60)) throw new NeedsReview(`Continente: prices were last checked on ${portugueseDate(checked!)}`);

  const kwh = String.raw`(\d+,\d+ €/kWh)`;
  find(text, /(O preço é fixo por kWh e depende apenas do tipo de posto\. É igual em todas as lojas\.)/, "Continente: same price everywhere");
  // The last column deducts a voucher for purchases and is ignored.
  const [ac, fastKw, fast, ultraKw, ultra] = find(text, new RegExp(
    String.raw`Preço \(IVA incluído\) Com benefício Cartão Continente Normal até 22 kW \(AC\) ${kwh} ${kwh.replace("(", "(?:")} ` +
    String.raw`Rápido até (\d+) kW \(DC\) ${kwh} ${kwh.replace("(", "(?:")} Ultrarrápido até (\d+) kW \(DC\) ${kwh} `), "Continente: app prices");
  const universal = find(text, new RegExp(
    String.raw`Carregador de acesso universal Preço \(IVA incluído\) AC ${kwh} DC ${kwh} Ultrarrápido \(DC\) ${kwh} `), "Continente: prices without app");
  const [minutes, fee] = find(text,
    /Quando o carregamento termina, .{0,80} tem (\d+) minutos de tolerância para libertar o lugar\. A partir daí paga (\d+,\d+ €) por minuto ?\./, "Continente: blocking fee");

  const energy = (prices: string[]): ParsedTariff["versions"][number]["energy"] => {
    const [a, b, c] = prices.map((p) => parseAmount(p));
    return [
      { price: a!, precision: "exact", ...AC },
      { price: b!, precision: "exact", current: "DC", power_kw: { up_to: Number(fastKw) } },
      { price: c!, precision: "exact", current: "DC", power_kw: { over: Number(fastKw), up_to: Number(ultraKw) } },
    ];
  };
  return [
    tariff({ id: "continente-app", provider: "continente", name: "Plug&Charge", kind: "registered" }, url, {
      base_fee: null,
      energy: energy([ac!, fast!, ultra!]),
      blocking_fee: { status: "applies", rules: [
        { per_minute: parseAmount(fee!), after_minutes: Number(minutes), after_charging: true, max: null },
      ] },
      notes: "Requires the Cartão Continente and its app. Purchases above 30 € earn a credit per kWh, which is not deducted here.",
    }, "third_party"),
    tariff({ id: "continente-adhoc", provider: "continente", name: "Carregadores de acesso universal", kind: "adhoc" }, url, {
      base_fee: null,
      energy: energy(universal),
      blocking_fee: { status: "unknown" },
      notes: "Bank card, only at the chargers with universal access in some stores.",
    }, "third_party"),
  ];
}

export const continente: Provider = {
  id: "continente", name: "Continente", url,
  load: async (fetchText, today) => parseContinente(await fetchText(url, "pt"), today),
};
