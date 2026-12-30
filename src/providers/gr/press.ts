import type { ParsedTariff } from "../../schema.ts";
import { addDays, cents, find, NeedsReview, pageText, parseAmount, type Provider } from "../../util.ts";
import { tariff, type Energy } from "./common.ts";
import { loadRegister, registerPrices, registerUrl, type PowerClass, type Register } from "./register.ts";

/**
 * gocar.gr compares the prices of all Greek networks in one article that it keeps up to date. It is used for operators
 * whose own website shows no prices or rejects bots.
 */
const url = "https://www.gocar.gr/news/feed/39860,ereyna_diktyo_fortiseis_f8hnotera_hlektr.html";

export function articleText(html: string, today: string): string {
  const [updated] = find(html, /"dateModified": ?"(\d{4}-\d\d-\d\d)T/, "gocar.gr: date");
  if (today > addDays(updated!, 90)) throw new NeedsReview(`gocar.gr: article has not been updated since ${updated}`);
  return pageText(html);
}

const kwh = String.raw`(\d,\d\d €[/\\]kWh)`;
const amounts = (text: string, pattern: string, what: string) =>
  find(text, new RegExp(pattern), `gocar.gr: ${what}`).map((p) => parseAmount(p.replace("\\", "/")));
const exact = (price: number, rule: PowerClass): Energy => ({ price, precision: "exact", ...rule });

const AC: PowerClass = { current: "AC" };
const DC: PowerClass = { current: "DC" };
const DC_KW = (power_kw: PowerClass["power_kw"]): PowerClass => ({ current: "DC", power_kw });

interface Network {
  id: string;
  name: string;
  /** Party id in the register */
  party: string;
  classes: PowerClass[];
  /** Member price per class, followed by the surcharge for everyone else */
  pattern: string;
}

const DEI_BLUE: Network = {
  id: "dei-blue", name: "DEI blue", party: "PPC",
  classes: [AC, DC_KW({ below: 150 }), DC_KW({ at_least: 150 })],
  pattern: `Η ΔΕΗ με το δίκτυο PPC Blue χρεώνει ${kwh} στους AC φορτιστές, ${kwh} στους DC ταχυφορτιστές κάτω των 150 kW και ${kwh} ` +
    `στους DC ταχυφορτιστές από 150 kW και πάνω\\. Για τους μη εγγεγραμμένους χρήστες, όλες οι τιμές είναι ${kwh} ακριβότερες\\.`,
};
const EKO: Network = {
  id: "eko", name: "EKO Charge&Go", party: "HEC",
  // The article says 180-240 and over 240 kW. According to the register, 250 kW chargers belong to the lower class.
  classes: [AC, DC_KW({ below: 50 }), DC_KW({ at_least: 50, up_to: 150 }), DC_KW({ over: 150, up_to: 250 }), DC_KW({ over: 250 })],
  pattern: `Η EKO Charge&Go για όσους κάνουν εγγραφή και γίνουν μέλη χρεώνει ${kwh} στους AC φορτιστές, ${kwh} στους DC που είναι κάτω από 50 kW, ` +
    `${kwh} στους DC που είναι 50-150 kW, ${kwh} για DC με ισχύ 180-240 kW και ${kwh} για DC με ισχύ πάνω από 240 kW\\. ` +
    `Για τους μη εγγεγραμμένους χρήστες, η χρέωση σε όλους τους φορτιστές είναι ${kwh} παραπάνω\\.`,
};

const label = ({ current, power_kw: p }: PowerClass) =>
  [current, p?.over !== undefined && `over ${p.over}`, p?.at_least !== undefined && `from ${p.at_least}`, p?.below !== undefined && `below ${p.below}`,
    p?.up_to !== undefined && `up to ${p.up_to}`, p && "kW"].filter(Boolean).join(" ");

/** Ad hoc prices from the register, member prices from the article where it agrees with the register about the ad hoc price */
export function parseNetwork({ id, party, classes, pattern }: Network, register: Register, article: string, today: string): ParsedTariff[] {
  const reported = registerPrices(register, party, classes, today);
  const member = amounts(article, pattern, id);
  const surcharge = member.pop()!;
  const rows = classes.map((rule, i) => ({ rule, member: member[i]!, guest: cents(member[i]! + surcharge), prices: reported[i]! }));

  const adhocNotes = ["Reported by the operator to the public register MYFAH excl. VAT, converted with the VAT rate stated there. A few stations differ."];
  const adhoc = rows.map(({ rule, guest, prices }): Energy => {
    if (prices.length === 1) return exact(prices[0]!, rule);
    if (prices.includes(guest)) {
      adhocNotes.push(`${label(rule)}: the register lists ${prices.join(" and ")} for the same connectors, gocar.gr states ${guest}.`);
      return exact(guest, rule);
    }
    return { price: prices[0]!, price_max: prices.at(-1)!, precision: "range", ...rule };
  });

  const confirmed = rows.filter((r) => r.prices.includes(r.guest));
  const doubtful = rows.filter((r) => !r.prices.includes(r.guest));
  if (confirmed.length < doubtful.length) throw new NeedsReview(`gocar.gr: ${id} prices no longer match the register`);
  const memberNotes = doubtful.map(({ rule, member, guest, prices }) =>
    `${label(rule)}: left out, because gocar.gr states ${member} for members and ${guest} without registration, but the register ${prices.join(" and ")}.`);
  return [
    tariff({ id: `${id}-registered`, provider: id, name: "Registered users", kind: "registered" }, url,
      { energy: confirmed.map((r) => exact(r.member, r.rule)), ...(memberNotes.length ? { notes: memberNotes.join(" ") } : {}) }, "third_party"),
    tariff({ id: `${id}-adhoc`, provider: id, name: "Without registration", kind: "adhoc" }, registerUrl,
      { energy: adhoc, notes: adhocNotes.join(" ") }, "third_party"),
  ];
}

const VAT_NOTE = "The source does not mention VAT, its prices for other networks match those the operators state incl. VAT.";

export function parseBlink(article: string): ParsedTariff[] {
  const [adhocAc, adhocDc, ac, dc] = amounts(article,
    `Το δίκτυο Blink χρεώνει ${kwh} στους AC φορτιστές και ${kwh} στους DC ταχυφορτιστές\\. ` +
    `Για όσους κάνουν εγγραφή οι τιμές πέφτουν στα ${kwh} για AC φόρτιση και ${kwh} στους DC ταχυφορτιστές\\.`, "Blink");
  return [
    tariff({ id: "blink-registered", provider: "blink", name: "Registered users", kind: "registered" }, url, { energy: [exact(ac!, AC), exact(dc!, DC)], notes: VAT_NOTE }, "third_party"),
    tariff({ id: "blink-adhoc", provider: "blink", name: "Without registration", kind: "adhoc" }, url, { energy: [exact(adhocAc!, AC), exact(adhocDc!, DC)], notes: VAT_NOTE }, "third_party"),
  ];
}

export function parseJoltie(article: string): ParsedTariff[] {
  const [ac, dc] = amounts(article, `Το δίκτυο της Joltie χρεώνει ${kwh} στους AC φορτιστές και ${kwh} στους DC ταχυφορτιστές\\.`, "Joltie");
  return [tariff({ id: "joltie-app", provider: "joltie", name: "Joltie App", kind: "registered" }, url, {
    energy: [exact(ac!, AC), exact(dc!, DC)],
    notes: `The source does not say whether the price also applies without registration. ${VAT_NOTE}`,
  }, "third_party")];
}

const network = (n: Network): Provider => ({
  id: n.id, name: n.name, url,
  load: async (fetchText, today) => {
    const [register, html] = await Promise.all([loadRegister(), fetchText(url, "el")]);
    return parseNetwork(n, register, articleText(html, today), today);
  },
});
const fromArticle = (id: string, name: string, parse: (article: string) => ParsedTariff[]): Provider => ({
  id, name, url, load: async (fetchText, today) => parse(articleText(await fetchText(url, "el"), today)),
});

export const networks = { deiBlue: DEI_BLUE, eko: EKO };
export const deiBlue = network(DEI_BLUE);
export const eko = network(EKO);
export const blink = fromArticle("blink", "Blink Charging Hellas", parseBlink);
export const joltie = fromArticle("joltie", "Joltie", parseJoltie);
