import type { ParsedTariff } from "../../schema.ts";
import { addDays, find, germanDate, NeedsReview, pageText } from "../../util.ts";
import { eur, provider, tariff } from "./common.ts";

const url = "https://zanas.kaufland.bg/strategiya-za-ustoichivost/ustoichivost-v-kaufland/elektromobilnost-kaufland.html";
/** Kaufland's page is an announcement from 2025. GoElectric.bg (CC BY 4.0) checks the price every week, both have to agree. */
const checkUrl = "https://www.goelectric.bg/zarezhdane/ceni";

export function parseKaufland(html: string, checkHtml: string, today: string): ParsedTariff[] {
  const text = pageText(html);
  const [date, price] = find(text, new RegExp(
    String.raw`От (\d\d\.\d\d\.\d{4}) г\. Kaufland България намалява цената за kWh на зарядните си станции за електромобили .{0,40}?` +
    String.raw`Така потребителите ще могат да зареждат превозните си средства на \d,\d\d лв\. \((\d,\d\d) € ?\)/kWh, вместо на досегашните`, "i"), "Kaufland: price");
  find(text, /(Цената за киловатчас за всички типове заряд)/, "Kaufland: same price for AC and DC");
  const valid_from = germanDate(date!);
  if ([...text.matchAll(/\d\d\.\d\d\.\d{4}/g)].some(([d]) => germanDate(d) > valid_from)) throw new NeedsReview("Kaufland: the page has a newer date than the price");

  const [checked] = find(checkHtml, /"dateModified": ?"(\d{4}-\d\d-\d\d)"/, "GoElectric.bg: date");
  if (today > addDays(checked!, 60)) throw new NeedsReview(`GoElectric.bg: prices have not been checked since ${checked}`);
  const listed = find(pageText(checkHtml), /Kaufland QR код \+ банкова карта (\d\.\d\d) \d+ kW (\d\.\d\d) \d+ kW/, "GoElectric.bg: Kaufland");
  if (listed.some((p) => eur(p) !== eur(price!))) throw new NeedsReview(`Kaufland: own page states ${price}, GoElectric.bg ${listed.join(" and ")}`);

  return [tariff({ id: "kaufland-adhoc", provider: "kaufland", name: "Kaufland", kind: "adhoc" }, url, {
    valid_from,
    energy: [{ price: eur(price!), precision: "exact" }],
    notes: "Same price for AC and DC, paid by card via the QR code at the charger. The page does not mention VAT.",
  })];
}

export const kaufland = provider("kaufland", "Kaufland", [url, checkUrl], ([html, check], today) => parseKaufland(html!, check!, today));
