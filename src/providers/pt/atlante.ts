import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { addIntermediates } from "../../certificates.ts";
import { portugueseDate, tariff } from "./common.ts";

const url = "https://atlante.energy/pt-pt/tarifas-de-energia/";
const appUrl = "https://atlante.energy/pt-pt/myatlante-app/";

/** `html` is the Portuguese tariff page, `appHtml` the page on the app, which has the base fee. */
export function parseAtlante(html: string, appHtml: string, today: string): ParsedTariff[] {
  const text = pageText(html);

  // Listed as "70c€/kWh"
  const cent = String.raw`(\d+)c€/kWh`;
  find(text, /(O tarifário ad-hoc inclui todos os custos, nomeadamente [^.]* e o IVA\.)/, "Atlante: scope of the ad hoc prices");
  const [slow, medium, fast] = find(text, new RegExp(
    `Carregadores até 99kW \\S+ 99kW ${cent} Carregadores de 100-180kW 100-180kW ${cent} ` +
    `Carregadores com potência superior a 300kW 300kW ${cent} Fatura`), "Atlante: ad hoc prices").map((c) => parseAmount(`${c} Cent`));

  const [date, app, go] = find(text, new RegExp(
    String.raw`Novo preço único e transparente – A partir de (\d+ de \p{L}+ de \d{4}) Com a Atlante todos os carregamentos na rede rápida e ultra-rápida ` +
    String.raw`nacional \(50 kW ou mais\), dentro e fora da rede Atlante, têm um valor total de (\d+,\d+ ?€/kWh) ?, já com energia, taxa de utilização e impostos\. ` +
    String.raw`Se fizeres a subscrição AtlanteGo ?, este preço será de (\d+,\d+ ?€/kWh)\.`, "u"), "Atlante: single price");
  // The app page lists AtlanteGo for all countries. Only the Portuguese block mentions the national network.
  const [goAgain, fee] = find(pageText(appHtml), new RegExp(
    String.raw`carrega com a AtlanteGo a (\d+,\d+ €/kWh) e (?:(?!AtlanteGo a ).)*?A subscrição AtlanteGo inclui: Preço fixo em toda a rede de carregamento ` +
    String.raw`rápido e ultrarrápido nacional (?:(?!AtlanteGo).){0,200}? (\d+,\d+ €)/mês\.`), "Atlante: base fee");
  if (parseAmount(goAgain!) !== parseAmount(go!)) throw new Error("Atlante: the two pages state different prices for AtlanteGo");

  const adhoc = tariff({ id: "atlante-adhoc", provider: "atlante", name: "Preços ad-hoc", kind: "adhoc" }, url, {
    base_fee: null,
    energy: [
      { price: slow!, precision: "exact", power_kw: { up_to: 99 } },
      { price: medium!, precision: "exact", power_kw: { at_least: 100, up_to: 180 } },
      { price: fast!, precision: "exact", power_kw: { over: 300 } },
    ],
    blocking_fee: { status: "unknown" },
    notes: "Payment by card terminal or QR code. The power is the maximum of the charger. The page has no price for chargers between 180 and 300 kW.",
  });
  // Until then the page does not state the price that currently applies.
  const valid_from = portugueseDate(date!);
  if (today < valid_from) return [adhoc];
  const single = (price: string) => ({
    valid_from,
    energy: [{ price: parseAmount(price), precision: "exact" as const, current: "DC" as const, power_kw: { at_least: 50 } }],
    blocking_fee: { status: "unknown" as const },
    notes: "All costs included. Also applies at fast chargers of other operators in Portugal. Below 50 kW the price depends on the station.",
  });
  return [
    adhoc,
    tariff({ id: "atlante-app", provider: "atlante", name: "myAtlante", kind: "registered" }, url, { base_fee: null, ...single(app!) }),
    tariff({ id: "atlante-go", provider: "atlante", name: "AtlanteGo", kind: "subscription" }, url, {
      base_fee: { amount: parseAmount(fee!), per: "month" }, ...single(go!),
    }),
  ];
}

export const atlante: Provider = {
  id: "atlante", name: "Atlante", url,
  load: async (fetchText, today) => {
    addIntermediates();
    return parseAtlante(await fetchText(url, "pt"), await fetchText(appUrl, "pt"), today);
  },
};
