import type { ParsedTariff } from "../../schema.ts";
import { find, pageText } from "../../util.ts";
import { exact, provider, tariff } from "./common.ts";

const url = "https://electrocharge.bg/bg/ceni/";
const termsUrl = "https://electrocharge.bg/bg/obshi-usloviya-za-polzvane-na-electrochargebg-za-zarezhdane-na-elektricheski-prevozni-sredstva-eps-na-zaryadna-stanciya/";

export function parseElectrocharge(html: string, termsHtml: string): ParsedTariff[] {
  // The page mixes Cyrillic and Latin letters in "АС" and "DС".
  const [ac, dc] = find(pageText(html), new RegExp(
    String.raw`Цени на зарядните станции на Electrocharge: - за [AА][CС] зарядни станции (\S+) € за киловатчас с ДДС; - за D[CС] зарядни станции (\S+) € за киловатчас с ДДС\.`),
  "Electrocharge: prices");
  const [after] = find(pageText(termsHtml),
    /„такса престой“, в случай че ЕПС, е престояло повече от (\d+) минути на зарядна станция на Оператора след изтичане на времето, необходимо за неговото пълно зареждане/,
    "Electrocharge: idle fee in the terms");
  return [tariff({ id: "electrocharge-adhoc", provider: "electrocharge", name: "Electrocharge", kind: "adhoc" }, url, {
    energy: [exact(ac!, { current: "AC" }), exact(dc!, { current: "DC" })],
    notes: `There is an idle fee from ${after} minutes after the vehicle is fully charged. Its amount is only shown in the app.`,
  })];
}

export const electrocharge = provider("electrocharge", "Electrocharge (Electrohold)", [url, termsUrl], ([html, terms]) => parseElectrocharge(html!, terms!));
