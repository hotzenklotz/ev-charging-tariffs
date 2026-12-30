import type { ParsedTariff } from "../../schema.ts";
import { find, pageText } from "../../util.ts";
import { huf, provider, tariff } from "./common.ts";

const url = "https://www.lidl.hu/c/e-tolto/s10018220";

export function parseLidl(html: string): ParsedTariff[] {
  const [ac, dc, webAc, webDc] = find(pageText(html),
    /Lidl Plus applikáción keresztül történő töltés esetén: AC: (\S+) Ft\/kWh DC: (\S+) Ft\/kWh A weboldalon keresztül történő töltés esetén: AC: (\S+) Ft\/kWh DC: (\S+) Ft\/kWh Amennyiben/,
    "Lidl: prices");
  const terms = (ac: string, dc: string, notes: string) => ({
    base_fee: null,
    energy: [{ price: huf(ac), precision: "exact" as const, current: "AC" as const }, { price: huf(dc), precision: "exact" as const, current: "DC" as const }],
    blocking_fee: { status: "unknown" as const },
    notes: `${notes}Mobiliti is gradually taking over the chargers. Those already taken over cannot be used with these tariffs.`,
  });
  return [
    tariff({ id: "lidl-plus", provider: "lidl", name: "Lidl Plus", kind: "registered" }, url, terms(ac!, dc!, "")),
    tariff({ id: "lidl-adhoc", provider: "lidl", name: "Töltés alkalmazás nélkül", kind: "adhoc" }, url,
      terms(webAc!, webDc!, "Paid online, the contract is with ChargePoint Austria. ")),
  ];
}

export const lidl = provider("lidl", "Lidl", [url], ([html]) => parseLidl(html!));
