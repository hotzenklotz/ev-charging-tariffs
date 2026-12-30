import { find, pageText, type Provider } from "../../util.ts";
import { euros, exact, tariff } from "./common.ts";

const url = "https://rechargeinfra.com/fi/hinnat/";

const DC_UP_TO_50 = { current: "DC", power_kw: { up_to: 50 } } as const;
const DC_OVER_50 = { current: "DC", power_kw: { over: 50 } } as const;

export function parseRecharge(html: string) {
  const kwh = String.raw`(EUR \d+,\d+ \/ kWh)`;
  const move = String.raw`kun sinulla on Recharge Move tilaus ${kwh} (\d+,\d+ €) kuukaudessa\.`;
  const p = find(pageText(html), new RegExp(
    String.raw`Peruslataus \(AC\) \(enintään 43 kW\) ${kwh} Pikalataus \(DC\) \(enintään 50 kW\) ${kwh} ${move} ` +
    String.raw`DC yli 50kW ja Suurteholataus \(enintään 400 kW\) ${kwh} ${move}`), "Recharge: prices");
  if (p[3] !== p[6]) throw new Error("Recharge: contradictory base fees");
  return [
    tariff({ id: "recharge-adhoc", provider: "recharge", name: "Hinnat", kind: "adhoc" }, url, {
      energy: [exact(p[0]!, { current: "AC", power_kw: { up_to: 43 } }), exact(p[1]!, DC_UP_TO_50), exact(p[4]!, DC_OVER_50)],
      blocking_fee: { status: "unknown" },
      notes: "According to the page the price depends on the payment service, and the app has better prices. It does not say by how much.",
    }),
    tariff({ id: "recharge-move", provider: "recharge", name: "Recharge Move", kind: "subscription" }, url, {
      base_fee: { amount: euros(p[3]!), per: "month" },
      energy: [exact(p[2]!, DC_UP_TO_50), exact(p[5]!, DC_OVER_50)],
      blocking_fee: { status: "unknown" },
      notes: "The page states no subscription price for AC.",
    }),
  ];
}

export const recharge: Provider = {
  id: "recharge", name: "Recharge", url,
  load: async (fetchText) => parseRecharge(await fetchText(url, "fi")),
};
