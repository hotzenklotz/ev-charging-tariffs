import type { ParsedTariff } from "../../schema.ts";
import { cents, pageText, type Provider } from "../../util.ts";
import { find, pln, tariff, type Energy } from "./common.ts";

const url = "https://moya-energia.pl/dla-ciebie/";
const packagesUrl = "https://pakietyev.moya-energia.pl/";

export function parseMoya(html: string, packagesHtml: string): ParsedTariff[] {
  const text = pageText(html);
  const amounts = String.raw`(\d,\d\d(?: [–/] \d,\d\d)*) zł/kWh`;
  const [day, dayFrom, dayTo, night, nightFrom, nightTo, dc60, dc120, dc180, dc400] = find(text, new RegExp(
    String.raw`AC 22 kW ${amounts} Taryfa dzienna: (\d+:\d\d) – (\d+:\d\d) ${amounts} Taryfa nocna: (\d+:\d\d) – (\d+:\d\d) ` +
    String.raw`DC 60 kW ${amounts} DC 120 kW ${amounts} DC 180 kW ${amounts} DC 400 kW ${amounts} \*Stan na dzień`), "Moya: prices");
  const [surcharge] = find(text,
    /Ceny podane powyżej dotyczą ładowania autoryzowanego przez aplikacje mobilne\. W przypadku płatności przy użyciu terminala płatniczego przy stacji ładowania obowiązuje dopłata w wysokości (\d,\d\d zł)\/kWh/,
    "Moya: surcharge at the terminal");

  const window = (from: string, to: string) => ({ from: from.padStart(5, "0"), to: to.padStart(5, "0") });
  /** Lists the prices of all stations, such as "2,29 / 2,39 / 2,49" */
  const energy = (change: number) => {
    const rule = (list: string, restriction: Omit<Energy, "price" | "price_max" | "precision">): Energy => {
      const values = list.split(/ [–/] /).map((v) => cents(pln(`${v} zł`) + change));
      const [price, price_max] = [Math.min(...values), Math.max(...values)];
      return price === price_max ? { price, precision: "exact", ...restriction } : { price, price_max, precision: "range", ...restriction };
    };
    return [
      rule(day!, { current: "AC", time: window(dayFrom!, dayTo!) }),
      rule(night!, { current: "AC", time: window(nightFrom!, nightTo!) }),
      rule(dc60!, { current: "DC", power_kw: { up_to: 60 } }),
      rule(dc120!, { current: "DC", power_kw: { over: 60, up_to: 120 } }),
      rule(dc180!, { current: "DC", power_kw: { over: 120, up_to: 180 } }),
      rule(dc400!, { current: "DC", power_kw: { over: 180, up_to: 400 } }),
    ];
  };
  const blocking_fee = { status: "unknown" as const };
  const packages = pageText(packagesHtml);
  return [
    tariff({ id: "moya-app", provider: "moya", name: "Super MOYA", kind: "registered" }, url, [{ base_fee: null, energy: energy(0), blocking_fee }]),
    tariff({ id: "moya-adhoc", provider: "moya", name: "Terminal płatniczy", kind: "adhoc" }, url, [{ base_fee: null, energy: energy(pln(surcharge!)), blocking_fee }]),
    ...["Start", "Turbo"].map((name) => {
      const [fee, discount] = find(packages,
        new RegExp(String.raw`Pakiet EV MOYA energia ${name} .{1,40} (\d+,\d\d zł) / 30 dni Ładujesz (\d+ gr/kWh) taniej`), `Moya: package ${name}`);
      return tariff({ id: `moya-${name.toLowerCase()}`, provider: "moya", name: `Pakiet ${name}`, kind: "subscription" }, packagesUrl, [{
        base_fee: { amount: pln(fee!), per: "month" }, energy: energy(-pln(discount!)), blocking_fee,
        notes: `The base fee is due every 30 days. ${discount} off the price in the app.`,
      }]);
    }),
  ];
}

export const moya: Provider = {
  id: "moya", name: "MOYA energia", url,
  load: async (fetchText) => {
    const [html, packages] = await Promise.all([fetchText(url, "pl"), fetchText(packagesUrl, "pl")]);
    return parseMoya(html, packages);
  },
};
