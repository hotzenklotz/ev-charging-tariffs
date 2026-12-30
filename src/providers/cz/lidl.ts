import type { ParsedTariff } from "../../schema.ts";
import { pageText, type Provider } from "../../util.ts";
import { czk, find, tariff } from "./common.ts";

const url = "https://www.lidl.cz/c/e-mobilita/s10012567";

export function parseLidl(html: string): ParsedTariff[] {
  const [ac, dc] = find(pageText(html),
    /Zvýhodněná cena za kilowatthodinu s Lidl Plus je: AC: (\S+) Kč za kWh DC: (\S+) Kč za kWh (?!\p{Lu}+:)/u, "Lidl: prices");
  return [tariff({ id: "lidl-plus", provider: "lidl", name: "Lidl Plus", kind: "registered" }, url, {
    base_fee: null,
    energy: [{ price: czk(ac!), precision: "exact", current: "AC" }, { price: czk(dc!), precision: "exact", current: "DC" }],
    blocking_fee: { status: "unknown" },
  })];
}

export const lidl: Provider = {
  id: "lidl", name: "Lidl", url,
  load: async (fetchText) => parseLidl(await fetchText(url, "cs")),
};
