import { z } from "zod";
import edpManualJson from "./manual/edp.json" with { type: "json" };
import { ParsedTariff } from "../../schema.ts";
import { find, NeedsReview, pageText, parseAmount, type Provider } from "../../util.ts";
import { portugueseDate, tariff } from "./common.ts";

/**
 * EDP itself only publishes the energy part of its card price, without the fee of the station. The drivers' association UVE
 * publishes the all-inclusive price its members pay at EDP's stations.
 */
const url = "https://www.uve.pt/page/protocolo-edp-uve-preco-fixo/";

export function parseEdpUve(html: string, today: string): ParsedTariff[] {
  const text = pageText(html);
  const [from, price, until] = find(text, new RegExp(
    String.raw`tarifa exclusiva com tudo incluído ?, nos carregamentos realizados na rede pública EDP\. Esta tarifa, de preço fixo e sem custos adicionais ?, ` +
    String.raw`será atualizada a (\d+ de \p{L}+ de \d{4}), para o valor de (\d+,\d+ €/ ?kWh) e estará em vigor até (\d+ de \p{L}+ de \d{4}) ?,`, "u"), "EDP/UVE: price");
  const [again] = find(text, /os associados UVE beneficiam de (\d+,\d+ €\/ ?kWh) ?, independentemente do horário e da potência de carregamento/, "EDP/UVE: conditions");
  const amount = (s: string) => parseAmount(s.replace("/ ", "/"));
  if (amount(again!) !== amount(price!)) throw new Error("EDP/UVE: page states two different prices");
  const [valid_from, end] = [portugueseDate(from!), portugueseDate(until!)];
  if (today > end) throw new NeedsReview(`EDP/UVE: price was only announced until ${end}`);
  // Until then the page does not state the price that currently applies.
  if (today < valid_from) return [];
  return [tariff({
    id: "edp-uve", provider: "edp", name: "Cartão EDP Charge / UVE", kind: "registered",
    eligibility: { type: "membership", description: "Members of the drivers' association UVE" },
  }, url, {
    valid_from,
    base_fee: null,
    energy: [{ price: amount(price!), precision: "exact" }],
    blocking_fee: { status: "unknown" },
    notes: `All costs included, agreed until ${end}. Stations where card and station fee add up to less charge the lower price. ` +
      "The membership fee of UVE is not included.",
  }, "third_party")];
}

const manualTariffs = z.array(ParsedTariff).parse(edpManualJson);

export const edp: Provider = {
  id: "edp", name: "EDP", url,
  load: async (fetchText, today) => [...manualTariffs, ...parseEdpUve(await fetchText(url, "pt"), today)],
};
