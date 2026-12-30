import type { ParsedTariff } from "../../schema.ts";
import { find, pageText } from "../../util.ts";
import { eur, exact, provider, tariff } from "./common.ts";

const url = "https://www.omv.bg/bg/mobilnost-i-zarezhdane/elektricheski-zariadni-stantcii/omv-emotion-tarifi";

export function parseOmv(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [below, from, rows, after, per_minute] = find(text, new RegExp(
    String.raw`Тарифен план Бързи зарядни станции <(\d+) kW Ултрабързи зарядни станции >=(\d+) kW Месечна такса Начин на плащане (.{0,600}?) ` +
    String.raw`\*Посочените цени са с включен ДДС\. .{0,100}?След (\d+) минути зареждане на зарядните станции OMV eMotion ` +
    String.raw`се начислява такса за продължително заемане на зарядната станция в размер на (\d+,\d+) €/мин\.`), "OMV: price table");
  return ([["Boost", "subscription"], ["Flow", "registered"], ["Start", "adhoc"]] as const).map(([short, kind]) => {
    const name = `eMotion ${short}`;
    const [fast, ultra, fee] = find(rows!, new RegExp(
      String.raw`${name} \([^)]+\) (\S+) €/kWh (\S+) €/kWh (Без такса|\S+ €/месец) ${short === "Start" ? "Платежен терминал" : "OMV eMotion App"}`), `OMV: ${name}`);
    if ((fee === "Без такса") !== (kind !== "subscription")) throw new Error(`OMV: unexpected base fee of ${name}`);
    return tariff({ id: `omv-${kind === "adhoc" ? kind : short.toLowerCase()}`, provider: "omv", name, kind }, url, {
      base_fee: kind === "subscription" ? { amount: eur(fee!.replace(" €/месец", "")), per: "month" } : null,
      energy: [
        exact(fast!, { current: "DC", power_kw: { below: Number(below) } }),
        exact(ultra!, { current: "DC", power_kw: { at_least: Number(from) } }),
      ],
      blocking_fee: { status: "applies", rules: [{ per_minute: eur(per_minute!), after_minutes: Number(after), max: null }] },
    });
  });
}

export const omv = provider("omv", "OMV eMotion", [url], ([html]) => parseOmv(html!));
