import type { FeeRule, ParsedTariff } from "../../schema.ts";
import { AC, germanDate, pageText, parseAmount, type Provider } from "../../util.ts";

/** Municipal utilities: mostly AC, prices as plain text on their own website */

const DC = { current: "DC" } as const;
const DC_UP_TO_50 = { current: "DC", power_kw: { up_to: 50 } } as const;
const DC_OVER_50 = { current: "DC", power_kw: { over: 50 } } as const;
type Rule = Pick<ParsedTariff["versions"][number]["energy"][number], "current" | "power_kw" | "session_fee">;

const exact = (price: string, rule: Rule) => ({ price: parseAmount(price), precision: "exact" as const, ...rule });
const hour = (h: string) => `${h.padStart(2, "0")}:00`;
/** "ab der 241. Minute" means that 240 minutes are free */
const free = (minute: string) => Math.floor(Number(minute) / 10) * 10;

function find(text: string, pattern: RegExp, what: string): string[] {
  const m = text.match(pattern);
  if (!m) throw new Error(`${what} not found`);
  return m.slice(1);
}

type Terms = Omit<ParsedTariff["versions"][number], "source" | "valid_from"> & { valid_from?: string | null };
const tariff = (
  meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind" | "eligibility">, url: string, ...versions: Terms[]
): ParsedTariff => ({
  ...meta,
  versions: versions.map((v) => ({ ...v, valid_from: v.valid_from ?? null, source: { url, method: "scraped" as const } })),
});

const swmUrl = "https://www.swm.de/elektromobilitaet/oeffentliche-ladestationen/ladekarte-e-auto";
const swmAdhocUrl = "https://www.swm.de/elektromobilitaet/oeffentliche-ladestationen";

export function parseSwm(cardHtml: string, adhocHtml: string): ParsedTariff[] {
  const card = pageText(cardHtml), adhoc = pageText(adhocHtml);
  find(card, /(Eine Blockiergebühr wird nur an Ladesäulen anderer Anbieter erhoben)/, "SWM: blocking fee");
  const blocking_fee = { status: "none" as const };
  const plans = ["Flex", "Komfort", "Pro"].map((name) => {
    const [fee, ac, dc] = find(card, new RegExp(
      String.raw`${name}-Tarif (\d+(?:,\d+)? €) Grundgebühr pro Monat und Ladekarte Laden an SWM Ladestationen AC \(Normalladen\) (\S+ €/kWh) DC / HPC \(Schnellladen\) (\S+ €/kWh)`,
    ), `SWM: tariff ${name}`);
    const amount = parseAmount(fee!);
    return tariff(
      { id: `swm-${name.toLowerCase()}`, provider: "swm", name: `${name}-Tarif`, kind: amount ? "subscription" : "registered" }, swmUrl,
      { base_fee: amount ? { amount, per: "month" } : null, energy: [exact(ac!, AC), exact(dc!, DC)], blocking_fee },
    );
  });
  const [ac, dc] = find(adhoc,
    /Ad-hoc-Preis an SWM Ladestationen: Normalladen \(AC\): (\S+ €\/kWh) Schnellladen \(DC\): (\S+ €\/kWh) Keine Blockiergebühr/, "SWM: ad hoc price");
  return [
    ...plans,
    tariff({ id: "swm-adhoc", provider: "swm", name: "Ad hoc", kind: "adhoc" }, swmAdhocUrl,
      { base_fee: null, energy: [exact(ac!, AC), exact(dc!, DC)], blocking_fee }),
  ];
}

const bswUrl = "https://berlinerstadtwerke.de/oeffentliche-ladeinfrastruktur/";

export function parseBerlinerStadtwerke(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [ac, acFrom, acFee, dc, dcFrom, dcFee, max, nightFrom, nightTo] = find(text, new RegExp(
    String.raw`Ad-hoc-Tarif \(ohne Vertragsbindung\) an öffentlichen Ladestationen der Berliner Stadtwerke ` +
    String.raw`AC (\S+ Euro/kWh) Blockiergebühr ab der (\d+)\. Minute \(.{1,30}?\)\*\* (\S+ Euro)/Minute ` +
    String.raw`DC (\S+ Euro/kWh) Blockiergebühr ab der (\d+)\. Minute \(.{1,30}?\)\* (\S+ Euro)/Minute ` +
    String.raw`\* Die Obergrenze der Berechnung der Blockiergebühr liegt bei maximal (\d+) Euro\. ` +
    String.raw`\*\* keine Berechnung von (\d+):00 bis (\d+):00 Uhr`), "Berliner Stadtwerke: ad hoc price");
  const [since] = find(text, /Ad-hoc-Preise \(brutto\) an den Ladestationen der Berliner Stadtwerke ab (\d+\.\d+\.\d{4})/, "Berliner Stadtwerke: effective date");
  return [tariff({ id: "berliner-stadtwerke-adhoc", provider: "berliner-stadtwerke", name: "Ad-hoc-Tarif", kind: "adhoc" }, bswUrl, {
    valid_from: germanDate(since!),
    base_fee: null,
    energy: [exact(ac!, AC), exact(dc!, DC)],
    blocking_fee: { status: "applies", rules: [
      { current: "AC", per_minute: parseAmount(acFee!), after_minutes: free(acFrom!), max: null, time: { from: hour(nightTo!), to: hour(nightFrom!) } },
      { current: "DC", per_minute: parseAmount(dcFee!), after_minutes: free(dcFrom!), max: Number(max) },
    ] },
  })];
}

const henwUrl = "https://www.henw-mobil.de/de/laden/oeffentliches_laden";

export function parseHenw(html: string): ParsedTariff[] {
  const [slow, session, hpc] = find(pageText(html),
    /Preise Spontanladen Lademenge an AC und Low-DC Ladepunkten (\S+ €) pro kWh Preis pro Ladevorgang an AC und Low-DC Ladepunkten (\S+ €) Lademenge an HPC Ladepunkten (\S+ €) pro kWh/,
    "Hamburger Energiewerke: ad hoc price");
  const session_fee = parseAmount(session!);
  return [tariff({ id: "henw-adhoc", provider: "henw", name: "Spontanladen", kind: "adhoc" }, henwUrl, {
    base_fee: null,
    energy: [exact(slow!, { ...AC, session_fee }), exact(slow!, { ...DC_UP_TO_50, session_fee }), exact(hpc!, DC_OVER_50)],
    blocking_fee: { status: "unknown" },
  })];
}

const tankeUrl = "https://www.tanke.io/oeffentliche-ladestationen/";

export function parseTanke(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [ac, acFrom, acFee, from, to] = find(text,
    /Ladetyp AC Normalladestation (\S+ €\/kWh) Belegungsgebühr ab (\d+)\. Minute (\S+ €)\/Minute Abrechnungszeitraum Belegungsgebühr (\d+)[–-](\d+) Uhr/, "TankE: AC price");
  const [dc, dcFrom, dcFee] = find(text,
    /Ladetyp DC Schnellladestation (\S+ €\/kWh) Belegungsgebühr ab (\d+)\. Minute (\S+ €)\/Minute Abrechnungszeitraum Belegungsgebühr 24\/7/, "TankE: DC price");
  return [tariff({ id: "tanke-adhoc", provider: "tanke", name: "Ad hoc", kind: "adhoc" }, tankeUrl, {
    base_fee: null,
    energy: [exact(ac!, AC), exact(dc!, DC)],
    blocking_fee: { status: "applies", rules: [
      { current: "AC", per_minute: parseAmount(acFee!), after_minutes: free(acFrom!), max: null, time: { from: hour(from!), to: hour(to!) } },
      { current: "DC", per_minute: parseAmount(dcFee!), after_minutes: free(dcFrom!), max: null },
    ] },
    notes: "According to TankE an overview only, the price at the station is authoritative.",
  })];
}

const enercityUrl = "https://www.enercity.de/privatkunden/produkte/elektromobilitaet/easygo";

export function parseEnercity(html: string): ParsedTariff[] {
  const text = pageText(html);
  const kwh = String.raw`Normales Laden \(AC\) (\S+ €/kWh)\* Schnelles Laden \(DC\) (\S+ €/kWh)\*`;
  const [fixAc, fixDc, smartFee, smartAc, smartDc] = find(text, new RegExp(
    String.raw`easyGo FixLaden Grundpreis 0,00 €/Monat ${kwh} easyGo SmartLaden Grundpreis (\S+ €)/Monat ${kwh}`), "enercity: prices");
  const [rate, acFrom, dcFrom, max, nightFrom, nightTo] = find(text,
    /Blockiergebühr i\.H\.v\. (\S+ €)\/min bei AC ab der (\d+)\. Minute und bei DC\/HPC ab der (\d+)\. Minute .{0,60}maximal (\d+),00 € begrenzt\. Die Blockiergebühr entfällt an AC-Ladestationen von enercity in der Zeit von (\d+):00 bis (\d+):00 Uhr/,
    "enercity: blocking fee");
  const fees = (per: string, cap: string, ac: string, ...dc: [string, Pick<FeeRule, "current" | "power_kw">][]) => ({
    status: "applies" as const,
    rules: [
      { current: "AC" as const, per_minute: parseAmount(per), after_minutes: free(ac), max: Number(cap), time: { from: hour(nightTo!), to: hour(nightFrom!) } },
      ...dc.map(([minute, rule]) => ({ ...rule, per_minute: parseAmount(per), after_minutes: free(minute), max: Number(cap) })),
    ],
  });
  const now = fees(rate!, max!, acFrom!, [dcFrom!, DC]);
  const fix: Terms[] = [{ base_fee: null, energy: [exact(fixAc!, AC), exact(fixDc!, DC)], blocking_fee: now }];
  const smart: Terms[] = [{
    base_fee: { amount: parseAmount(smartFee!), per: "month" }, energy: [exact(smartAc!, AC), exact(smartDc!, DC)], blocking_fee: now,
  }];

  const announced = text.match(/Neue Preise ab dem (\d+\.\d+\.\d{4})/);
  if (announced) {
    const valid_from = germanDate(announced[1]!);
    const [fAc, fDc, sAc, sDc, sFee] = find(text, new RegExp(
      String.raw`Neue Preise ab dem \S+ easyGo FixLaden ${kwh} easyGo SmartLaden ${kwh} \+ Grundpreis weiterhin (\S+ €)/Monat`), "enercity: announced prices");
    const [per, ac, slow, hpc, cap] = find(text,
      /Blockiergebühr passen wir auf (\S+ €) pro Minute an\. Sie greift bei AC ab der (\d+)\. Minute, bei DC bis einschließlich 50 kW ab der (\d+)\. Minute und bei HPC über 50 kW ab der (\d+)\.? Minute\. .{0,90}Maximal fallen (\d+),00 € pro Ladevorgang an/,
      "enercity: announced blocking fee");
    const blocking_fee = fees(per!, cap!, ac!, [slow!, DC_UP_TO_50], [hpc!, DC_OVER_50]);
    fix.push({ valid_from, base_fee: null, energy: [exact(fAc!, AC), exact(fDc!, DC)], blocking_fee });
    smart.push({ valid_from, base_fee: { amount: parseAmount(sFee!), per: "month" }, energy: [exact(sAc!, AC), exact(sDc!, DC)], blocking_fee });
  }
  return [
    tariff({ id: "enercity-fix", provider: "enercity", name: "easyGo FixLaden", kind: "registered" }, enercityUrl, ...fix),
    tariff({ id: "enercity-smart", provider: "enercity", name: "easyGo SmartLaden", kind: "subscription" }, enercityUrl, ...smart),
  ];
}

const nergieUrl = "https://www.n-ergie.de/privatkunden/produkte/elektromobilitaet/unterwegs_laden";
const lvpUrl = "https://ladeverbundplus.de/laden/";

/** Slow DC is billed like AC, both at N-ERGIE and in the LadeVerbundPlus. */
const slowFast = (slow: string, fast: string) => [exact(slow, AC), exact(slow, DC_UP_TO_50), exact(fast, DC_OVER_50)];
const slowFastFee = (per: string, slow: string, fast: string, nightFrom: string, nightTo: string) => ({
  status: "possible" as const,
  rules: [
    { current: "AC" as const, per_minute: parseAmount(per), after_minutes: Number(slow), max: null, time: { from: nightTo, to: nightFrom } },
    { ...DC_UP_TO_50, per_minute: parseAmount(per), after_minutes: Number(slow), max: null },
    { ...DC_OVER_50, per_minute: parseAmount(per), after_minutes: Number(fast), max: null },
  ],
});

export function parseNergie(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [since, slow, fast] = find(text,
    /\(gültig ab (\d+\. \p{L}+ \d{4})\): Normalladen \(AC 11\/22 kW sowie DC 50 kW\) Schnellladen \(DC und HPC über 50 kW\) Ladesäulen von der N-ERGIE (\d+ ct) \/ kWh? ?\* (\d+ ct) \/ kW/u,
    "N-ERGIE: customer prices");
  const [ac, dc] = find(text, /AdHoc Laden an N-ERGIE Ladesäulen liegen bei (\d+ ?ct\/kWh) AC\* und (\d+ ?ct\/kWh) DC/, "N-ERGIE: ad hoc price");
  const [per, slowMin, fastMin, from, to] = find(text,
    /Blockiergebühr: (\d+ ct)\/Min\. ab (\d+) Minuten \(Normalladen\) bzw\. ab (\d+) Minuten \(Schnellladen\)\. Zwischen (\d+:00) und (\d+:00) Uhr wird keine Blockiergebühr an AC/, "N-ERGIE: blocking fee");
  const blocking_fee = slowFastFee(per!, slowMin!, fastMin!, from!, to!);
  return [
    tariff({
      id: "n-ergie-customer", provider: "n-ergie", name: "N-ERGIE Kunden", kind: "registered",
      eligibility: { type: "energy_contract", description: "N-ERGIE customers" },
    }, nergieUrl, { valid_from: germanDate(since!), base_fee: null, energy: slowFast(slow!, fast!), blocking_fee }),
    tariff({ id: "n-ergie-adhoc", provider: "n-ergie", name: "Ad hoc", kind: "adhoc" }, nergieUrl,
      { base_fee: null, energy: [exact(ac!, AC), exact(dc!, DC)], blocking_fee }),
  ];
}

export function parseLadeverbund(html: string): ParsedTariff[] {
  const text = pageText(html);
  const price = String.raw`(\d+ ct/kWh)`;
  const prices = (name: string) => find(text, new RegExp(
    `${name}-Tarif AC an LadeVerbundPlus Ladesäulen ${price} ${name}-Tarif DC an LadeVerbundPlus Ladesäulen ${price}`), `LadeVerbundPlus: ${name} tariff`);
  const [app, partner] = [prices("LadeVerbundPlus"), prices("Partner")];
  const [slowMin, per, fastMin, from, to] = [
    ...find(text, /50 kW DC-Ladestationen im LadeVerbundPlus Abrechnung nach dem AC-Preismodell Blockiergebühr AC\*\* \d+ ct\/Min\. ab (\d+) Minuten Blockiergebühr DC (\d+ ct)\/Min\. ab (\d+) Minuten/, "LadeVerbundPlus: blocking fee"),
    ...find(text, /Zwischen (\d+:00) und (\d+:00) Uhr wird keine Blockiergebühr an AC/, "LadeVerbundPlus: night rule"),
  ];
  const blocking_fee = slowFastFee(per!, slowMin!, fastMin!, from!, to!);
  return [
    tariff({ id: "ladeverbundplus-app", provider: "ladeverbundplus", name: "LadeVerbundPlus-Tarif", kind: "registered" }, lvpUrl,
      { base_fee: null, energy: slowFast(app[0]!, app[1]!), blocking_fee }),
    tariff({
      id: "ladeverbundplus-partner", provider: "ladeverbundplus", name: "Partner-Tarif", kind: "registered",
      eligibility: { type: "energy_contract", description: "Customers of participating municipal utilities" },
    }, lvpUrl, { base_fee: null, energy: slowFast(partner[0]!, partner[1]!), blocking_fee }),
  ];
}

const simple = (id: string, name: string, url: string, parse: (html: string) => ParsedTariff[]): Provider => ({
  id, name, url, load: async (fetchText) => parse(await fetchText(url)),
});

export const cityProviders: Provider[] = [
  {
    id: "swm", name: "Stadtwerke München", url: swmUrl,
    load: async (fetchText) => {
      const [card, adhoc] = await Promise.all([fetchText(swmUrl), fetchText(swmAdhocUrl)]);
      return parseSwm(card, adhoc);
    },
  },
  simple("henw", "Hamburger Energiewerke", henwUrl, parseHenw),
  simple("enercity", "enercity", enercityUrl, parseEnercity),
  simple("tanke", "TankE", tankeUrl, parseTanke),
  simple("n-ergie", "N-ERGIE", nergieUrl, parseNergie),
  simple("ladeverbundplus", "LadeVerbundPlus", lvpUrl, parseLadeverbund),
  simple("berliner-stadtwerke", "Berliner Stadtwerke", bswUrl, parseBerlinerStadtwerke),
];
