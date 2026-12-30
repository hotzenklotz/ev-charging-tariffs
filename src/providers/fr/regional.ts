import * as cheerio from "cheerio";
import type { FeeRule, ParsedTariff } from "../../schema.ts";
import { parseAmount, squash } from "../../util.ts";
import { exact, find, frenchText, provider, tariff } from "./common.ts";

/** Public networks of regions and conurbations */

const ebornUrl = "https://eborn.fr/tarifs/";

export function parseEborn(html: string): ParsedTariff[] {
  const text = frenchText(html).replace(/ ?\*+/g, "");
  const kwh = String.raw`(\d,\d+ €) / kWh Pénalité post-charge : (\d,\d+ €) / min`;
  const rows = ["Charge accélérée Jusqu’à 25kW", "Charge rapide Entre 25 et 60kW", "Charge ultra-rapide Supérieure à 60kW"].map((label) =>
    find(text, new RegExp(`${label} Abonné à la carte ${kwh} Abonné au forfait .{0,110}? Non abonné ${kwh}`), `eborn: ${label}`));
  const [year] = find(text, /Tarif de l’abonnement Abonné à la carte (\d+ €) Abonnement annuel/, "eborn: base fee");
  const [free] = find(text, /La pénalité post-charge s’applique à partir de (\d+) minutes après la détection de fin de la recharge/, "eborn: fee after charging");

  const bands = [{ up_to: 25 }, { over: 25, up_to: 60 }, { over: 60 }];
  const terms = (column: number) => ({
    energy: rows.map((r, i) => exact(r[column]!, { power_kw: bands[i]! })),
    // The schema counts free minutes from the start of the session, here they start when charging ends.
    blocking_fee: { status: "unknown" as const },
    notes: `Idle fee from ${free} minutes after the end of charging: ${rows.map((r) => parseAmount(r[column + 1]!).toFixed(3)).join(", ")} € per minute `
      + "up to 25 kW, up to 60 kW and above, up to 25 kW only from 8:00 to 20:00."
      + (column === 2 ? " Above 25 kW, the price also applies to slower charging with a type 2 plug." : ""),
  });
  return [
    tariff({ id: "eborn-adhoc", provider: "eborn", name: "Non abonné", kind: "adhoc" }, ebornUrl, { base_fee: null, ...terms(2) }),
    tariff({ id: "eborn-a-la-carte", provider: "eborn", name: "Abonné à la carte", kind: "subscription" }, ebornUrl,
      { base_fee: { amount: parseAmount(year!), per: "year" }, ...terms(0) }),
  ];
}

const metropolisUrl = "https://www.metropolis-recharge.fr/";

export function parseMetropolis(html: string): ParsedTariff[] {
  const text = frenchText(html);
  const [fee, express, instead] = find(text,
    /Tarifs publics \S+ € par an (\d+\.\d+ €) par mois .{0,80}?Recharges Express < 180 kW à (\S+ € \/ kWh) \(au lieu de (\S+ €)\) & Tarifs publics pour le reste/,
    "Métropolis: subscription");
  const [minutes, slow, slowFee, normal, normalFee, fast, fastFee] = find(text,
    /Après (\d+)min sans charge 3\.7kW (\S+€\/kWh) (\S+€)\/min\S* 3\.7 à 22–25kW (\S+€\/kWh) (\S+€)\/min\S* 180kW \(Express\) (\S+€\/kWh) (\S+€)\/min/,
    "Métropolis: public prices");
  if (parseAmount(instead!) !== parseAmount(fast!)) throw new Error("Métropolis: contradictory Express prices");

  const energy = (expressPrice: string) => [
    exact(slow!, { power_kw: { up_to: 3.7 } }), exact(normal!, { power_kw: { over: 3.7, up_to: 25 } }), exact(expressPrice, { power_kw: { over: 25 } }),
  ];
  const [a, b, c] = [slowFee, normalFee, fastFee].map((f) => parseAmount(f!).toFixed(2));
  // As at eborn, the free minutes start when charging ends.
  const blocking_fee = { status: "unknown" as const };
  const notes = `Idle fee from ${minutes} minutes after the end of charging: ${a}, ${b}, ${c} € per minute up to 3.7 kW, up to 25 kW and Express, partly higher in Neuilly-sur-Seine and at Express stations.`;
  return [
    tariff({ id: "metropolis-adhoc", provider: "metropolis", name: "Sans abonnement", kind: "adhoc" }, metropolisUrl,
      { base_fee: null, energy: energy(fast!), blocking_fee, notes }),
    tariff({ id: "metropolis-mensuel", provider: "metropolis", name: "Mensuel", kind: "subscription" }, metropolisUrl,
      { base_fee: { amount: parseAmount(fee!), per: "month" }, energy: energy(express!), blocking_fee, notes }),
  ];
}

const ouestChargeUrl = "https://ouestcharge.fr/tarifs-borne-ouest-charge/";

/** Prices are set per department, so they are given as a range. */
export function parseOuestCharge(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const headings = $(".tar h2").toArray().map((el) => {
    const [kind, price] = find(squash($(el).text()), /^Borne (normale|rapide|ultra rapide) : (\S+€ \/ kWh)$/, "Ouest Charge: price");
    const surcharge = find(squash($(el).nextUntil("h2").text()), /\+ (\d+€) pour les non abonnés/, "Ouest Charge: surcharge")[0]!;
    return { ac: kind === "normale", price: parseAmount(price!), surcharge: parseAmount(surcharge) };
  });
  const surcharges = new Set(headings.map((h) => h.surcharge));
  if (surcharges.size !== 1) throw new Error("Ouest Charge: no uniform surcharge");
  const session_fee = [...surcharges][0]!;
  const range = (ac: boolean) => {
    const prices = headings.filter((h) => h.ac === ac).map((h) => h.price);
    if (!prices.length) throw new Error("Ouest Charge: kind of charger missing");
    const [low, high] = [Math.min(...prices), Math.max(...prices)];
    return low === high ? { price: low, precision: "exact" as const } : { price: low, price_max: high, precision: "range" as const };
  };
  return [tariff({ id: "ouest-charge-adhoc", provider: "ouest-charge", name: "Non abonné", kind: "adhoc" }, ouestChargeUrl, {
    base_fee: null,
    energy: [{ ...range(true), current: "AC", session_fee }, { ...range(false), current: "DC", session_fee }],
    blocking_fee: { status: "unknown" },
    notes: "Depends on the department and, for DC, on the power. Subscribers do not pay the fee per session. "
      + "Most departments charge per minute after a certain time. The page has no prices for Vendée, Mayenne, Sarthe and Morbihan.",
  })];
}

const mobiveUrl = "https://mobive.fr/nos-offres-et-tarifs/";

export function parseMobive(html: string): ParsedTariff[] {
  const text = frenchText(html);
  const [d, m, y, main] = find(text,
    /Tarif à compter du (\d+)\/(\d+)\/(\d{4}) pour l’utilisation des bornes Mobive dans les départements 16, 17, 19, 23, 24, 33, 40, 47 et 87 (.+?) Tarif à compter du \S+ pour l’utilisation des bornes Mobive dans le département 64/,
    "MObiVE: prices");
  const [guest, subscriber] = find(main!, /Non abonnés à Mobive \(itinérants.+?\) (Modèle .+?) Tarif maximal .+? Abonnés à Mobive (Modèle .+?) Tarif maximal/, "MObiVE: price tables");
  const [year] = find(main!, /Je m'abonne pour seulement (\d+€)\/an/, "MObiVE: base fee");

  const minutes = (duration: string) => {
    const [h, min] = find(duration, /^(?:(\d+)h)?(?:(\d+)(?: minutes)?)?$/, "MObiVE: free time");
    return Number(h ?? 0) * 60 + Number(min ?? 0);
  };
  const terms = (table: string) => {
    const rows = [
      { label: "AC inférieure ou égale à 8 kVA", rule: { current: "AC", power_kw: { up_to: 8 } } },
      { label: "AC strictement supérieure à 8 kVA", rule: { current: "AC", power_kw: { over: 8 } } },
      { label: "DC comprise entre 22 kVA et 39 kVA", rule: { current: "DC", power_kw: { at_least: 22, up_to: 39 } } },
      { label: "DC comprise entre 40 kVA et 60 kVA", rule: { current: "DC", power_kw: { at_least: 40, up_to: 60 } } },
      { label: "DC strictement supérieure à 60 kVA", rule: { current: "DC", power_kw: { over: 60 } } },
    ] as const;
    return rows.map(({ label, rule }) => {
      const [after, time, price, fee] = find(table, new RegExp(
        String.raw`puissance ${label} Prix kWh Plus-value horaire à partir de (.{2,12}) de connexion \(€/min\) ` +
        String.raw`(☀ Tarif Jour \(7h/22h\) ☾ Tarif Nuit \(22h/7h\)|Tarif unique) (\S+ €)/kWh (\S+ €)/minute`), `MObiVE: ${label}`);
      const daytime = time !== "Tarif unique";
      if (daytime !== (rule.current === "AC")) throw new Error(`MObiVE: unexpected time windows for ${label}`);
      const feeRule: FeeRule = {
        ...rule, per_minute: parseAmount(fee!), after_minutes: minutes(after!), max: null,
        ...(daytime ? { time: { from: "07:00", to: "22:00" } } : {}),
      };
      return { energy: exact(price!, rule), feeRule };
    });
  };
  const build = (id: string, name: string, kind: ParsedTariff["kind"], table: string, fee: string | null) => {
    const rows = terms(table);
    return tariff({ id: `mobive-${id}`, provider: "mobive", name, kind }, mobiveUrl, {
      valid_from: `${y}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`,
      base_fee: fee ? { amount: parseAmount(fee), per: "year" } : null,
      energy: rows.map((r) => r.energy),
      blocking_fee: { status: "applies", rules: rows.map((r) => r.feeRule) },
      notes: "Other prices apply in the department Pyrénées-Atlantiques (64).",
    });
  };
  return [
    build("adhoc", "Non abonnés", "adhoc", guest!, null),
    build("subscriber", "Abonnés", "subscription", subscriber!, year!),
  ];
}

export const eborn = provider("eborn", "eborn", [ebornUrl], parseEborn);
export const metropolis = provider("metropolis", "Métropolis (Grand Paris)", [metropolisUrl], parseMetropolis);
export const ouestCharge = provider("ouest-charge", "Ouest Charge", [ouestChargeUrl], parseOuestCharge);
export const mobive = provider("mobive", "MObiVE", [mobiveUrl], parseMobive);
