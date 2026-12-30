import type { ParsedTariff } from "../../schema.ts";
import { AC, find, pageText } from "../../util.ts";
import { exact, provider, range, ron, tariff } from "./common.ts";

/** Charging networks, energy suppliers and municipal networks */

const eonUrl = "https://www.edri.com/ro-ro/tariffs";

export function parseEon(html: string): ParsedTariff[] {
  const text = pageText(html);
  const classes = [
    ["Încărcare curent alternativ Putere AC < 45 kW", { current: "AC", power_kw: { below: 45 } }],
    ["Încărcare rapidă Putere FC =< 100 kW", { current: "DC", power_kw: { up_to: 100 } }],
    ["Încărcare ultra rapidă Putere HPC 100–400 kW", { current: "DC", power_kw: { over: 100 } }],
  ] as const;
  const energy = classes.flatMap(([label, rule]) => {
    // Anything but zero means that a blocking fee has been filled in and has to be read.
    const [from, to, day, nightFrom, nightTo, night] = find(text, new RegExp(
      String.raw`${label} 0 Blocking Fee 0 Blocking Duration (?:Fără taxă de blocare pentru tariful de noapte )?` +
      String.raw`From Tarif zi \((\d\d)-(\d\d)\): (\d+\.\d+) RON/kWh?; Tarif noapte \((\d\d)-(\d\d)\): (\d+\.\d+) RON/kWh?(?!\S)`), `E.ON Drive: "${label}"`);
    if (from !== nightTo || to !== nightFrom) throw new Error("E.ON Drive: day and night do not cover 24 hours");
    return [
      { price: ron(day!), precision: "from" as const, ...rule, time: { from: `${from}:00`, to: `${to}:00` } },
      { price: ron(night!), precision: "from" as const, ...rule, time: { from: `${to}:00`, to: `${from}:00` } },
    ];
  });
  return [tariff({ id: "eon-adhoc", provider: "eon", name: "Ad-hoc", kind: "adhoc" }, eonUrl, {
    base_fee: null, energy, blocking_fee: { status: "unknown" },
    notes: "The page shows a blocking fee of 0, but also says that there is none for the AC night price, so there may be one during the day.",
  })];
}

const eldriveUrl = "https://www.eldrive.eu/ro-ro/pricing";
const eldriveTermsUrl = "https://www.eldrive.eu/ro-ro/terms-conditions";

export function parseEldrive(html: string, termsHtml: string): ParsedTariff[] {
  const [text, terms] = [pageText(html), pageText(termsHtml)];
  const vat = String.raw`\*Prețurile includ TVA`;
  const unit = String.raw`(\d+,\d+) lei/ ?unitate`;
  const [ac, low, high, dc] = find(text, new RegExp(
    String.raw`Stații de încărcare AC 22 kW ${unit} ${vat} Stații de încărcare DC (\d+) - (\d+) kW ${unit} ${vat}`), "Eldrive: standard prices");
  const [limit] = find(terms, /în limita a (\d+) unități de încărcare \(kWh\) pe durata Abonamentului/, "Eldrive: limit of the subscriptions");
  find(text, /(Abonamentele sunt disponibile doar pentru clienții persoane fizice)/, "Eldrive: private customers only");
  const plan = (name: string) => {
    const [fee, planAc, planDc] = find(text, new RegExp(
      String.raw`Eldrive ${name} - (\d+) lei/lună AC - ${unit} DC - ${unit} ${vat}`), `Eldrive: ${name}`);
    return tariff({ id: `eldrive-${name.toLowerCase()}`, provider: "eldrive", name: `Eldrive ${name}`, kind: "subscription" }, eldriveUrl, {
      base_fee: { amount: ron(fee!), per: "month" },
      energy: [exact(planAc!, AC), exact(planDc!, { current: "DC" })],
      blocking_fee: { status: "unknown" },
      notes: `For private customers only. Covers up to ${limit} kWh per month, after that the standard prices apply.`,
    });
  };
  return [
    tariff({ id: "eldrive-app", provider: "eldrive", name: "Eldrive", kind: "registered" }, eldriveUrl, {
      base_fee: null, energy: [exact(ac!, AC), exact(dc!, { current: "DC", power_kw: { at_least: Number(low), up_to: Number(high) } })],
      blocking_fee: { status: "unknown" },
    }),
    plan("SMART"), plan("PRO"),
  ];
}

const evconnectUrl = "https://evconnect.ro/tarife";

export function parseEvconnect(html: string): ParsedTariff[] {
  const text = pageText(html);
  const row = (suffix: string) =>
    String.raw`(\d+\.\d+) lei Tarif AC /unitate de încărcare \(kWh\)${suffix} (\d+\.\d+) lei Tarif DC /unitate de încărcare \(kWh\)${suffix}`;
  const [ac, dc, mallAc, mallDc] = find(text, new RegExp(
    String.raw`${row("")} \S*Tarife standard la staţiile noastre Evconnect / Voltrelli \S+ ` +
    String.raw`\S*Tarife standard la staţiile noastre Evconnect / Voltrelli din centre comerciale \S+ ${row(" centre comerciale")}`), "EVconnect: prices");
  const [minimum] = find(text, /Tariful minim \/sesiune de încărcare este (\d+) lei .{0,5}O unitate de încărcare = 1 kWh/, "EVconnect: minimum per session");
  return [tariff({ id: "evconnect-app", provider: "evconnect", name: "Voltrelli", kind: "registered" }, evconnectUrl, {
    base_fee: null,
    energy: [range([ac!, mallAc!], { current: "AC" }), range([dc!, mallDc!], { current: "DC" })],
    blocking_fee: { status: "unknown" },
    notes: `AC ${mallAc} and DC ${mallDc} lei/kWh at shopping centres, AC ${ac} and DC ${dc} lei/kWh elsewhere. At least ${minimum} lei are charged per session. `
      + "Partners set their own prices at their stations.",
  })];
}

const evspotsUrl = "https://evspots.ro/pret-incarcare/";

export function parseEvspots(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [ac, dc, fast, ultra] = find(text, new RegExp(
    String.raw`(\d+,\d+) lei / kWh încărcare lentă AC (\d+,\d+) lei / kWh încărcare rapidă DC (\d+,\d+) lei / kWh Up to 180 (\d+,\d+) lei / kWh Ultra fast 180 ` +
    "Tarife valabile la plata direct din aplicație"), "EV Spots: prices");
  // The page repeats the prices in its text.
  const repeated = find(text, new RegExp(
    String.raw`Pentru încărcarea lentă \(AC .{0,60}?preț de (\d+,\d+) lei / kWh Pentru încărcarea rapidă \(DC .{0,60}?preț de (\d+,\d+) lei / kWh ` +
    String.raw`Pentru încărcarea up-to-180 .{0,30}?preț de (\d+,\d+) lei / kWh Pentru încărcarea ultra-rapidă .{0,30}?preț de (\d+,\d+) lei / kWh`), "EV Spots: prices in the text");
  if (repeated.join() !== [ac, dc, fast, ultra].join()) throw new Error("EV Spots: the page states different prices");
  find(text, /(încărcarea lentă cu 22 kW\. În timp ce conectorii CSS2 ȘI CHAdeMO se folosesc pentru încărcarea rapidă de 50 kW)/, "EV Spots: power classes");
  return [tariff({ id: "evspots-app", provider: "evspots", name: "EV Spots", kind: "registered" }, evspotsUrl, {
    base_fee: null,
    energy: [
      exact(ac!, AC),
      exact(dc!, { current: "DC", power_kw: { up_to: 50 } }),
      exact(fast!, { current: "DC", power_kw: { over: 50, up_to: 180 } }),
      exact(ultra!, { current: "DC", power_kw: { over: 180 } }),
    ],
    blocking_fee: { status: "unknown" },
    notes: "Paid in the app. The page calls the two highest prices \"Up to 180\" and \"Ultra fast 180\", so it is not clear which one applies at exactly 180 kW.",
  })];
}

const sibiuUrl = "https://spadpp.sibiu.ro/Statie_incarcare";

export function parseSibiu(html: string): ParsedTariff[] {
  const [stations, ac, dc] = find(pageText(html),
    /SPADPP are în administrare un număr de (\d+) stații de încărcare vehicule electrice, tariful serviciului de încărcare este de (\d+(?:\.\d+)?) lei\/KWh \(AC\) si (\d+(?:\.\d+)?) lei\/KWh \(DC\)/,
    "Sibiu: prices");
  return [tariff({ id: "sibiu-adhoc", provider: "sibiu", name: "Tarif SPADPP", kind: "adhoc" }, sibiuUrl, {
    base_fee: null,
    energy: [exact(ac!, AC), exact(dc!, { current: "DC" })],
    blocking_fee: { status: "unknown" },
    notes: `${stations} stations of the city. Some car parks charge a parking fee on top.`,
  })];
}

export const eon = provider("eon", "E.ON Drive", [eonUrl], parseEon);
export const eldrive = provider("eldrive", "Eldrive", [eldriveUrl, eldriveTermsUrl], parseEldrive);
export const evconnect = provider("evconnect", "EVconnect / Voltrelli", [evconnectUrl], parseEvconnect);
export const evspots = provider("evspots", "EV Spots", [evspotsUrl], parseEvspots);
export const sibiu = provider("sibiu", "Municipiul Sibiu (SPADPP)", [sibiuUrl], parseSibiu);
