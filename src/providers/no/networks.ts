import type { ParsedTariff } from "../../schema.ts";
import { AC, DC_BELOW_150, DC_FROM_150, find, pageText, type Provider } from "../../util.ts";
import { exact, nok, simple, tariff, type Energy } from "./common.ts";

/** Charging networks active in large parts of Norway */

const DC = { current: "DC" } as const;

const rechargeUrl = "https://rechargeinfra.com/no/priser/";
const rechargePlansUrl = "https://rechargeinfra.com/no/abonnement/";

export function parseRecharge(pricesHtml: string, plansHtml: string): ParsedTariff[] {
  const [text, plans] = [pageText(pricesHtml), pageText(plansHtml)];
  const [normal] = find(text, /Normallader \(maks\. 22 kW\) (\d+,\d+ NOK)\/kWt/, "Recharge: price of normal chargers");
  const fast = (label: string) => find(text, new RegExp(
    String.raw`${label} (\d+,\d+ NOK)/kWt med Recharge Move abonnement (\d+,\d+ NOK)/kWt med et abonnement på (\d+),- per måned`), `Recharge: ${label}`);
  const slow = fast(String.raw`Hurtiglader \(maks\. 150 kW\)`), rapid = fast(String.raw`Lynlader \(fra 150-400 kW\)`);
  find(plans, /(\* Prisene gjelder hurtig- og lynladere)/, "Recharge: scope of the plans");
  const [move, fee] = find(plans, /Recharge MOVE .{0,80}?(Kr \d+,\d+)\/kWt per kWt med et abonnement på (\d+),- per måned/, "Recharge: Move");
  const [flow] = find(plans, /Recharge FLOW .{0,80}?(Kr \d+,\d+)\/kWt per kWt uten månedsavgift og ingen binding/, "Recharge: Flow");
  const [dropIn] = find(plans, /Drop-in For spontane ladere\. Betal direkte med kort\. (Kr \d+,\d+)\/kWt per kWt uten månedsavgift, abonnement eller app/, "Recharge: drop-in");
  const [dropInPrice, flowPrice, movePrice] = [dropIn!, flow!, move!].map((p) => nok(p.replace("Kr", "kr")));
  // Flow and drop-in cost the same so far. Otherwise the price page would no longer say to whom its prices apply.
  if ([slow, rapid].some(([p, m, f]) => nok(p!) !== dropInPrice || nok(p!) !== flowPrice || nok(m!) !== movePrice || f !== fee))
    throw new Error("Recharge: the two pages contradict each other");

  const energy = [exact(normal!, AC), exact(slow[0]!, DC_BELOW_150), exact(rapid[0]!, DC_FROM_150)];
  return [
    tariff("recharge", "adhoc", "Drop-in", "adhoc", rechargeUrl, { energy }),
    tariff("recharge", "flow", "Recharge Flow", "registered", rechargeUrl, { energy }),
    tariff("recharge", "move", "Recharge Move", "subscription", rechargePlansUrl, {
      monthly: Number(fee),
      energy: [exact(slow[1]!, DC_BELOW_150), exact(rapid[1]!, DC_FROM_150)],
      notes: "Only applies to rapid chargers. Existing subscribers keep the price from the time they signed up.",
    }),
  ];
}

export const recharge: Provider = {
  id: "recharge", name: "Recharge", url: rechargeUrl,
  load: async (fetchText) => parseRecharge(await fetchText(rechargeUrl, "nb"), await fetchText(rechargePlansUrl, "nb")),
};

const merUrl = "https://no.mer.eco/ladenettverk/priser/";

export function parseMer(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [fast, normal] = find(text,
    /Lyn- og hurtiglading 50-400 kw (\d+,\d+ kr per kWh) inkl\. mva Normallading < 50 kw (\d+,\d+ kr per kWh) inkl\. mva/, "Mer: prices");
  find(text, /(Mange velger drop-in og betaler med Vipps eller tæpper kortet\. Du betaler samme pris for ladingen uansett\.)/, "Mer: same price for drop-in");
  return [tariff("mer", "adhoc", "Drop-in", "adhoc", merUrl, {
    energy: [exact(normal!, { power_kw: { below: 50 } }), exact(fast!, { power_kw: { at_least: 50 } })],
    notes: "The same with the app or a charging tag. Members of Coop get 5 to 10 % back as a bonus.",
  })];
}

export const mer = simple("mer", "Mer", merUrl, parseMer);

const kopleUrl = "https://www.kople.no/veiledning/ladepris-detaljert-info/";

export function parseKople(html: string): ParsedTariff[] {
  const text = pageText(html);
  const kwh = String.raw`(\d+,\d+ kr/kWh)`;
  const area = (label: string) => find(text, new RegExp(
    String.raw`${label} ?\. Lyn og hurtiglading \(fra 47 kW\) Drop-in: ${kwh} Kople app/RFID: ${kwh} Nattpris kl\. (\d\d) til (\d\d): ${kwh} ` +
    String.raw`Normallading \(under 47 kW\) Drop-in: ${kwh} Kople app/RFID: ${kwh}`), `Kople: "${label}"`);
  const standard = area(String.raw`Standardpris Gjelder alle Kople lokasjoner som ikke ligger i Nord-Norge \(NO4\)`);
  const north = area(String.raw`Nord-Norge pris \(NO4\) Gjelder alle lokasjoner i strømprisområde NO4`);

  const rules = (p: string[], app: 0 | 1, where: Pick<Energy, "location">): Energy[] => [
    exact(p[5 + app]!, { power_kw: { below: 47 }, ...where }),
    exact(p[app]!, { power_kw: { at_least: 47 }, ...where }),
    exact(p[4]!, { power_kw: { at_least: 47 }, ...where, time: { from: `${p[2]}:00`, to: `${p[3]}:00` } }),
  ];
  const terms = (app: 0 | 1) => ({
    energy: [...rules(standard, app, {}), ...rules(north, app, { location: { id: "no4", name: "Nord-Norge (NO4)" } })],
    notes: "Only at Kople's own stations, not at those it runs for others. According to Kople, prices can vary by season and location.",
  });
  return [
    tariff("kople", "adhoc", "Drop-in", "adhoc", kopleUrl, terms(0)),
    tariff("kople", "app", "Kople app/RFID", "registered", kopleUrl, terms(1)),
  ];
}

export const kople = simple("kople", "Kople", kopleUrl, parseKople);

const evinyUrl = "https://hurtiglading.eviny.no/";

export function parseEviny(html: string): ParsedTariff[] {
  const [fast, normal] = find(pageText(html),
    /Våre ladepriser Eviny ladestasjoner: Hurtiglading\/lynlading: NOK (\d+,\d+ kr\/kWh) Normallading: NOK (\d+,\d+ kr\/kWh)/, "Eviny: prices");
  return [tariff("eviny", "adhoc", "Ad hoc", "adhoc", evinyUrl, {
    energy: [exact(normal!, AC), exact(fast!, DC)],
    notes: "The Bilkraft app shows the current price per station.",
  })];
}

export const eviny = simple("eviny", "Eviny", evinyUrl, parseEviny);
