import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, type Provider } from "../../util.ts";
import { exact, tariff } from "./common.ts";

const url = "https://www.lidl.hr/c/e-punionice/s10038053";

export function parseLidl(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [introAc, introDc] = find(text,
    /po povoljnijoj cijeni uz Lidl Plus app\. AC: (\d,\d\d) €\/kWh s PDV DC: (\d,\d\d) €\/kWh s PDV /, "Lidl: prices incl. VAT");
  const [ac, webAc, dc, webDc] = find(text, new RegExp(
    String.raw`Tip punjenja Punjenje s Lidl Plus aplikacijom Punjenje bez Lidl Plus aplikacije ` +
    String.raw`AC \(standardno\) (\d,\d\d) €/kWh (\d,\d\d) €/kWh DC \(Brzo\) (\d,\d\d) €/kWh (\d,\d\d) €/kWh Punjenje putem Roaminga`), "Lidl: price table");
  if (introAc !== ac || introDc !== dc) throw new Error("Lidl: the page states different prices");
  const terms = (ac: string, dc: string, notes: string) => ({
    base_fee: null,
    energy: [exact(ac, { current: "AC" }), exact(dc, { current: "DC" })],
    blocking_fee: { status: "unknown" as const },
    notes,
  });
  return [
    tariff({ id: "lidl-plus", provider: "lidl", name: "Lidl Plus", kind: "registered" }, url,
      terms(ac!, dc!, "According to the terms of use, prices may differ per location.")),
    tariff({ id: "lidl-adhoc", provider: "lidl", name: "Punjenje bez Lidl Plus aplikacije", kind: "adhoc" }, url,
      terms(webAc!, webDc!, "Paid online, the contract is with ChargePoint Austria.")),
  ];
}

export const lidl: Provider = {
  id: "lidl", name: "Lidl", url,
  load: async (fetchText) => parseLidl(await fetchText(url, "hr")),
};
