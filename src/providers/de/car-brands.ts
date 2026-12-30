import type { EnergyPrice, FeeRule, ParsedTariff } from "../../schema.ts";
import { adacUrl, parseAdac } from "./sources/adac.ts";
import { chargeCards, chargeCardsUrl } from "./sources/einfacheauto.ts";
import { pageText, parseAmount, type Provider } from "../../util.ts";

/**
 * Tariffs of car makers. Unlike all others, these are roaming tariffs: fixed prices apply in partner networks
 * (rules with `network`), elsewhere the price often varies and is unknown.
 */

const IONITY = { id: "ionity", name: "IONITY" };
const partners = (provider: string) => ({ id: `${provider}-partner`, name: "Selected partners of this tariff" });

interface Plan {
  id: string; provider: string; name: string; fee: number; energy: EnergyPrice[]; url: string;
  method: "scraped" | "third_party"; rules?: FeeRule[]; notes?: string;
}
const roaming = ({ id, provider, name, fee, energy, url, method, rules, notes }: Plan): ParsedTariff => ({
  id, provider, name, scope: "roaming", kind: fee ? "subscription" : "registered",
  versions: [{
    valid_from: null,
    base_fee: fee ? { amount: fee, per: "month" } : null,
    energy,
    blocking_fee: rules?.length ? { status: "possible", rules } : { status: "unknown" },
    source: { url, method },
    ...(energy.length ? (notes ? { notes } : {}) : { notes: "Prices vary by station and are only shown in the app." }),
  }],
});

function fromAdac(provider: string, networks: Record<string, { id: string; name: string }>, names: Record<string, string>) {
  return (html: string, today: string): ParsedTariff[] => {
    const adac = parseAdac(html, today);
    const network = (label: string) => {
      const n = networks[label];
      if (!n) throw new Error(`ADAC: unknown network "${label}" for ${provider}`);
      return n;
    };
    return Object.entries(names).map(([name, id]) => {
      const t = adac.tariff(name);
      return roaming({
        id, provider, name, url: adacUrl, method: "third_party",
        fee: t.baseFee ? parseAmount(t.baseFee) : 0,
        energy: (["AC", "DC"] as const).flatMap((current) =>
          t.fixedPrices(current).map(({ label, price }) => ({ ...price, current, network: network(label) }))),
        rules: t.blockingFees().map(({ label, ...rule }) => ({ ...rule, max: null, network: network(label) })),
      });
    });
  };
}

export const parseBmw = fromAdac("bmw", { Partnernetz: partners("bmw"), IONITY }, {
  "BMW Charging Flex": "bmw-flex",
  "BMW Charging Active": "bmw-active",
  "BMW Charging Flex + IONITY Plus": "bmw-flex-ionity",
  "BMW Charging Active + IONITY Plus": "bmw-active-ionity",
});

export const parseMercedes = fromAdac("mercedes", {
  "Preferred Partner": partners("mercedes"), IONITY,
  "Mercedes-Benz Charging Network": { id: "mercedes-charging-network", name: "Mercedes-Benz Charging Network" },
}, { "MB.CHARGE Public S": "mercedes-s", "MB.CHARGE Public M": "mercedes-m", "MB.CHARGE Public L": "mercedes-l" });

const elliUrl = "https://www.elli.eco/de/mobilitaet/oeffentliches-laden";
const cupraUrl = "https://www.cupra.com/de-de/e-mobility/elektromobilitaet/ev-ladetarife";

const exact = (price: string, rule: Omit<EnergyPrice, "price" | "precision">): EnergyPrice =>
  ({ price: parseAmount(price), precision: "exact", ...rule });

/** Prices such as "IONITY 0,48 € / kWh AC 0,52 € / kWh" */
function labelled(text: string, provider: string): EnergyPrice[] {
  const rules: Record<string, Omit<EnergyPrice, "price" | "precision">> = {
    AC: { current: "AC" }, "AC (Normalladen)": { current: "AC" }, DC: { current: "DC" }, "DC (Schnellladen)": { current: "DC" },
    IONITY: { current: "DC", network: IONITY }, EnBW: { network: { id: "enbw", name: "EnBW" } },
    "Selected Partners": { network: partners(provider) }, "SPN¹ ¹": { network: partners(provider) },
  };
  return [...text.matchAll(/(?<=^| )([A-Z][^€]*?) (\d+,\d+ €) \/ kWh/g)].map(([, before, price]) => {
    // The label is the end of the text before the price, the longest match wins.
    const label = Object.keys(rules).filter((l) => ` ${before}`.endsWith(` ${l}`)).sort((a, b) => b.length - a.length)[0];
    if (!label) throw new Error(`${provider}: unknown price "${before!.slice(-40)} ${price}"`);
    return exact(price!, rules[label]!);
  });
}

function parsePlans(text: string, provider: string, url: string, perMonth: string, plans: Record<string, string>): ParsedTariff[] {
  const names = Object.keys(plans);
  const starts = names.map((name) => {
    const m = text.match(new RegExp(String.raw`(?:^| )${name} (?:[^€]{0,90} )?(\d+,\d\d €) ?${perMonth}`));
    if (!m) throw new Error(`${provider}: tariff "${name}" not found`);
    return { name, fee: parseAmount(m[1]!), from: m.index! + m[0].length, at: m.index! };
  });
  return starts.map(({ name, fee, from }, i) => {
    const energy = labelled(text.slice(from, starts[i + 1]?.at), provider);
    if (!energy.length && fee) throw new Error(`${provider}: no price for "${name}"`);
    return roaming({ id: plans[name]!, provider, name, fee, energy, url, method: "scraped" });
  });
}

export function parseElli(html: string): ParsedTariff[] {
  // The page lists the tariffs of all countries one after the other. Only Germany has a tariff for EnBW.
  const countries = pageText(html).split(/(?=\bBase 0,00 \S+ monatlich)/);
  const german = countries.filter((c) => c.includes("EnBW Boost"));
  if (german.length !== 1) throw new Error("Elli: German tariffs not found unambiguously");
  return parsePlans(german[0]!, "elli", elliUrl, "monatlich", {
    Base: "elli-base", "EnBW Boost": "elli-enbw-boost", "IONITY Ultra": "elli-ionity-ultra", Premium: "elli-premium",
  });
}

export function parseCupra(html: string): ParsedTariff[] {
  return parsePlans(pageText(html).split(" ¹ Die Preise variieren")[0]!, "cupra", cupraUrl, "/Monat", {
    Free: "cupra-free", "IONITY Pro": "cupra-ionity-pro", Premium: "cupra-premium",
  });
}

/** Audi and MINI publish no readable prices themselves and are not listed by ADAC. */
function fromChargeCards(provider: string, slug: string, id: string) {
  return (html: string): ParsedTariff[] => {
    const card = chargeCards(html).find((c) => c.slug === slug);
    if (!card) throw new Error(`einfacheauto: charge card "${slug}" not found`);
    // A price of 0 means that it varies.
    const rule = (price: number, r: Omit<EnergyPrice, "price" | "precision">): EnergyPrice[] => (price ? [{ price, precision: "exact", ...r }] : []);
    const network = partners(provider);
    const energy = [
      ...rule(card.price_ac, { current: "AC" }), ...rule(card.price_dc, { current: "DC" }),
      ...rule(card.price_roaming_ac, { current: "AC", network }), ...rule(card.price_roaming_dc, { current: "DC", network }),
    ];
    if (!energy.length) throw new Error(`einfacheauto: no price for "${slug}"`);
    return [roaming({
      id, provider, name: card.full_name, fee: card.monthly_base_fee, energy, url: chargeCardsUrl, method: "third_party",
      notes: "From a comparison portal that is sometimes out of date.",
    })];
  };
}
export const parseAudi = fromChargeCards("audi", "audi-pro", "audi-pro");
export const parseMini = fromChargeCards("mini", "mini-active", "mini-active");

const page = (
  id: string, name: string, url: string, source: string, parse: (html: string, today: string) => ParsedTariff[],
): Provider => ({ id, name, url, load: async (fetchText, today) => parse(await fetchText(source), today) });

export const carBrands: Provider[] = [
  page("audi", "Audi charging", "https://www.audi.de/", chargeCardsUrl, parseAudi),
  page("bmw", "BMW Charging", "https://bmw-public-charging.com/web/de/bmw-de/tariffs", adacUrl, parseBmw),
  page("cupra", "CUPRA Charging", cupraUrl, cupraUrl, parseCupra),
  page("elli", "Elli (Volkswagen)", elliUrl, elliUrl, parseElli),
  page("mercedes", "Mercedes-Benz MB.CHARGE", "https://eu.charge.mercedes-benz.com/web/de/mb-de/tariffs", adacUrl, parseMercedes),
  page("mini", "MINI Charging", "https://www.mini.de/", chargeCardsUrl, parseMini),
];
