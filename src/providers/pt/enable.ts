import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { addIntermediates } from "../../certificates.ts";
import { tariff } from "./common.ts";

const url = "https://www.enable-mobility.com/condutores";

const CLASSES = [
  { name: "Fast", label: String.raw`até (?<to>\d+) kW` },
  { name: "Fast\\+", label: String.raw`de (?<from>\d+) a (?<to>\d+) kW` },
  { name: "UltraFast", label: String.raw`(?<from>\d+) kW ou mais` },
];

export function parseEnable(html: string): ParsedTariff[] {
  // Only the ad hoc section. The price of the app further up excludes the fee of the station, network fees and taxes.
  const [section] = find(pageText(html), new RegExp(
    String.raw`Preço final por kWh, tudo incluído (Ad-hoc Fast .*?) Preço inclui tarifa OPC, tarifa de energia, TAR, tarifa EGME, IEC e IVA\.`), "Enable Mobility: ad hoc section");
  const rows = CLASSES.map(({ name, label }) => {
    const m = section!.match(new RegExp(
      String.raw`Ad-hoc ${name} Equipamentos com potência máxima ${label} (?<price>\d+,\d+ €/kWh) Taxa de ocupação (?<fee>\d+,\d+ €)/min após (?<minutes>\d+) min(?= Ad-hoc|$)`));
    if (!m) throw new Error(`Enable Mobility: price of ${name} not found`);
    const { from, to, price, fee, minutes } = m.groups!;
    const power_kw = { ...(from && { at_least: Number(from) }), ...(to && { up_to: Number(to) }) };
    return { power_kw, price: parseAmount(price!), fee: parseAmount(fee!), minutes: Number(minutes) };
  });
  if (section!.split("Ad-hoc ").length !== CLASSES.length + 1) throw new Error("Enable Mobility: unknown power class");
  return [tariff({ id: "enable-mobility-adhoc", provider: "enable-mobility", name: "Ad-hoc", kind: "adhoc" }, url, {
    base_fee: null,
    energy: rows.map(({ price, power_kw }) => ({ price, precision: "exact", power_kw })),
    blocking_fee: {
      status: "applies",
      rules: rows.map(({ power_kw, fee, minutes }) => ({ power_kw, per_minute: fee, after_minutes: minutes, max: null })),
    },
    notes: "All costs included. The power is the maximum of the charger.",
  })];
}

export const enable: Provider = {
  id: "enable-mobility", name: "Enable Mobility", url,
  load: async (fetchText) => {
    addIntermediates();
    return parseEnable(await fetchText(url, "pt"));
  },
};
