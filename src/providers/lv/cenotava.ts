import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { addDays, cents, find, germanDate, NeedsReview, pageText, parsePrice, type Provider } from "../../util.ts";

/**
 * Operators without prices on their own website, or whose website does not allow reading them. The comparison site cenotava.lv
 * checks the prices of operators and of the national access point daily. Its terms ask for naming the source.
 */
const page = (slug: string) => `https://cenotava.lv/elektroauto-uzlade/${slug}`;
const SOURCE = "Source: Cenotava.lv.";

type Price = Pick<EnergyPrice, "price" | "price_max" | "precision">;

/** Prices of the three power classes, undefined if the operator does not publish one */
function read(html: string, name: string, today: string) {
  const [checked, rest] = find(pageText(html),
    new RegExp(`${name}: elektroauto uzlādes cenas .{1,80} ar PVN · pārbaudīts (\\d\\d\\.\\d\\d\\.\\d{4}) (.*?) Maksāšanas veidi `), `${name}: prices`);
  const date = germanDate(checked!);
  if (today > addDays(date, 14)) throw new NeedsReview(`cenotava.lv: ${name} prices have not been checked since ${date}`);
  const price = (label: string): Price | undefined => {
    const [value] = find(rest!, new RegExp(`${label} (Cena nav publicēta|\\d\\S* €/kWh(?= ≈))`), `${name}: ${label}`);
    return value === "Cena nav publicēta" ? undefined : parsePrice(value!);
  };
  return {
    ac: price("Lēnā \\(AC\\) līdz ~22–44 kW"),
    dc: price("Ātrā \\(DC\\) ~50–149 kW"),
    fast: price("Lieljaudas 150 kW un vairāk"),
    text: rest!,
  };
}

const AC = { current: "AC" } as const;
const DC = { current: "DC", power_kw: { below: 150 } } as const;
const FAST = { current: "DC", power_kw: { at_least: 150 } } as const;

const tariff = (meta: Omit<ParsedTariff, "versions">, slug: string, energy: EnergyPrice[], notes: string): ParsedTariff => ({
  ...meta,
  versions: [{
    valid_from: null, base_fee: null, energy, blocking_fee: { status: "unknown" },
    source: { url: page(slug), method: "third_party" }, notes: `${notes} ${SOURCE}`,
  }],
});

const discounted = (p: Price, percent: string): Price => {
  const factor = 1 - Number(percent) / 100;
  return { ...p, price: cents(p.price * factor), ...(p.price_max ? { price_max: cents(p.price_max * factor) } : {}) };
};

export function parseElektrum(html: string, today: string): ParsedTariff[] {
  const { ac, dc, fast, text } = read(html, "Elektrum Drive", today);
  if (!ac || !dc || !fast) throw new Error("Elektrum Drive: price missing");
  const [usual] = find(text, /Lielākajā daļā staciju: (AC \S+, DC \S+, lieljaudas \S+ €\/kWh)\./, "Elektrum Drive: usual prices");
  const [percent] = find(text, /Pēcapmaksas līguma klientiem −(\d+)%\./, "Elektrum Drive: discount");
  const note = `At most stations: ${usual!.replace("lieljaudas", "from 150 kW")}.`;
  return [
    tariff({ id: "elektrum-app", provider: "elektrum", name: "Elektrum Drive", kind: "registered" }, "elektrum-drive",
      [{ ...ac, ...AC }, { ...dc, ...DC }, { ...fast, ...FAST }],
      `${note} The source does not distinguish between app and payment card.`),
    tariff({ id: "elektrum-postpaid", provider: "elektrum", name: "Uzlāde ar pēcapmaksu", kind: "registered" }, "elektrum-drive",
      [{ ...discounted(ac, percent!), ...AC }, { ...discounted(dc, percent!), ...DC }, { ...discounted(fast, percent!), ...FAST }],
      `Contract with a monthly bill, ${percent} % off the normal price, rounded. According to Elektrum only after a charging session in the previous month. ${note.replace(":", " before the discount:")}`),
  ];
}

export function parseEnefit(html: string, today: string): ParsedTariff[] {
  const { ac, dc, fast, text } = read(html, "Enefit", today);
  const [nightFrom, nightTo, dayFrom, dayTo] = find(text,
    /Nakts cena (\d\d:\d\d)–(\d\d:\d\d), dienas cena (\d\d:\d\d)–(\d\d:\d\d)\./, "Enefit: day and night");
  if (nightFrom !== dayTo || nightTo !== dayFrom) throw new Error("Enefit: day and night do not add up");
  const [percent] = find(text, /Enefit elektrības klientiem \(privātpersonām\) −(\d+)%\./, "Enefit: discount");
  const [minimum] = find(text, /Minimālā maksa par uzlādi (\d+,\d\d €)\./, "Enefit: minimum charge");

  const energy = [{ price: ac, rule: AC }, { price: dc, rule: DC }, { price: fast, rule: FAST }].flatMap(({ price, rule }): EnergyPrice[] => {
    if (!price?.price_max) throw new Error("Enefit: no pair of night and day price");
    return [
      { price: price.price_max, precision: "from", ...rule, time: { from: dayFrom!, to: dayTo! } },
      { price: price.price, precision: "from", ...rule, time: { from: nightFrom!, to: nightTo! } },
    ];
  });
  const notes = `At least ${minimum} per session. Some stations have other prices, chargers between 100 and 150 kW partly the one from 150 kW.`;
  return [
    tariff({ id: "enefit-app", provider: "enefit", name: "Enefit", kind: "registered" }, "enefit", energy, notes),
    tariff({
      id: "enefit-energy-customer", provider: "enefit", name: "Enefit elektrības klientiem", kind: "registered",
      eligibility: { type: "energy_contract", description: "Private electricity customers of Enefit" },
    }, "enefit", energy.map((e) => ({ ...e, ...discounted(e, percent!) })), `${percent} % off the normal price, rounded. ${notes}`),
  ];
}

export function parseVirsi(html: string, today: string): ParsedTariff[] {
  const { ac, dc, fast } = read(html, "Virši", today);
  if (!dc || !fast) throw new Error("Virši: price missing");
  return [tariff({ id: "virsi-app", provider: "virsi", name: "Virši", kind: "registered" }, "virsi",
    [...(ac ? [{ ...ac, ...AC }] : []), { ...dc, ...DC }, { ...fast, ...FAST }],
    `Paid in the app of Virši or Mobilly.${ac ? "" : " No price for AC is published."}`)];
}

const provider = (id: string, name: string, slug: string, parse: (html: string, today: string) => ParsedTariff[]): Provider => ({
  id, name, url: page(slug),
  load: async (fetchText, today) => parse(await fetchText(page(slug), "lv"), today),
});

export const elektrum = provider("elektrum", "Elektrum Drive", "elektrum-drive", parseElektrum);
export const enefit = provider("enefit", "Enefit", "enefit", parseEnefit);
export const virsi = provider("virsi", "Virši", "virsi", parseVirsi);
