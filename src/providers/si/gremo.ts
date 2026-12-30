import type { FeeRule, ParsedTariff } from "../../schema.ts";
import { find, germanDate, pageText } from "../../util.ts";
import { eur, exact, provider, tariff } from "./common.ts";

const url = "https://www.gremonaelektriko.si/vozniki";

const AC = { current: "AC", power_kw: { up_to: 22 } } as const;
const DC = { current: "DC", power_kw: { up_to: 40 } } as const;
const ULTRA = { current: "DC", power_kw: { over: 40 } } as const;

const HEAD = "Tip polnilnice Postavka Enota mere Cena z DDV za registrirane uporabnike Gremo na elektriko Cena z DDV za neregistrirane uporabnike";
const N = String.raw`(\d+,\d\d) €`;
const row = (type: string, unregistered = N) =>
  String.raw`${type} Cena polnjenja kWh ${N} ${unregistered} Dodatek k ceni polnjenja nad (\d+) minut\*? EUR/min ${N} ${unregistered} `;

interface Row { registered: string; adhoc: string; fee: Omit<FeeRule, "current" | "power_kw"> }

export function parseGremo(html: string): ParsedTariff[] {
  // The page still shows the previous price list below the current one.
  const [since, list] = find(pageText(html),
    /Cenik storitev polnjenja na polnilnicah Elektra Ljubljana, d\. d\. \(od (\d+\. \d+\. \d{4})\) (CONA 1 .*?) Veljavnost od \1 /, "Gremo na elektriko: current price list");
  const valid_from = germanDate(since!);

  const zones = list!.split(/(?=CONA \d+ Cene)/).map((text, i) => {
    const name = `Cona ${i + 1}`;
    if (!text.startsWith(`CONA ${i + 1} Cene polnjenja AC `)) throw new Error(`Gremo na elektriko: ${name} not found`);
    const read = (heading: string, before: string, type: string): Row => {
      const [registered, adhoc, free, fee, adhocFee] = find(text, new RegExp(`${heading} ${HEAD} ${before}${row(type)}`), `Gremo na elektriko: ${type} in ${name}`);
      if (fee !== adhocFee) throw new Error(`Gremo na elektriko: fees in ${name} differ between users`);
      return { registered: registered!, adhoc: adhoc!, fee: { per_minute: eur(fee!), after_minutes: Number(free), max: null } };
    };
    const [from, to] = find(text, /\*Dodatek k ceni polnjenja se zaračunava za čas polnjenja nad 180 minut in se uporablja le od (\d+)\.00 do (\d+)\.00\./, `Gremo na elektriko: hours of the AC fee in ${name}`);
    const [startAc, startDc] = find(text, new RegExp(`Pristojbina AC ${N} Pristojbina DC ${N} Pristojbina se obračuna za vsako začeto polnjenje električnega vozila\\.`), `Gremo na elektriko: start fee in ${name}`);
    const ac = read("Cene polnjenja AC", "", "AC do 22 kW");
    const hours = { from: `${from!.padStart(2, "0")}:00`, to: `${to!.padStart(2, "0")}:00` };
    return {
      text, name, ac: { ...ac, fee: { ...ac.fee, time: hours } },
      dc: read("Cene polnjenja DC", "", "DC do 40 kW"),
      ultra: read("Cene polnjenja DC", row("DC do 40 kW").replaceAll("(", "(?:"), "DC nad 40 kW"),
      start: { ac: eur(startAc!), dc: eur(startDc!) }, location: { id: `cona-${i + 1}`, name },
    };
  });
  if (zones.length !== 3) throw new Error(`Gremo na elektriko: ${zones.length} zones instead of 3`);

  // The schema has no fees per zone.
  const feesOf = (z: (typeof zones)[number]): FeeRule[] => [{ ...AC, ...z.ac.fee }, { ...DC, ...z.dc.fee }, { ...ULTRA, ...z.ultra.fee }];
  const rules = feesOf(zones[0]!);
  if (zones.some((z) => JSON.stringify(feesOf(z)) !== JSON.stringify(rules))) throw new Error("Gremo na elektriko: fees differ between the zones");

  const notes = "Only at the stations of Elektro Ljubljana, which assigns each of them to a zone. Partners in the same app set their own prices.";
  const terms = (user: "registered" | "adhoc") => ({
    valid_from, base_fee: null,
    energy: zones.flatMap(({ ac, dc, ultra, start, location }) => [
      exact(ac[user], { ...AC, session_fee: start.ac, location }),
      exact(dc[user], { ...DC, session_fee: start.dc, location }),
      exact(ultra[user], { ...ULTRA, session_fee: start.dc, location }),
    ]),
    blocking_fee: { status: "applies" as const, rules }, notes,
  });

  const second = zones[1]!;
  const [optimised, optimisedFree, optimisedFee] = find(second.text, new RegExp(`Optimizirano polnjenje\\*\\* ${HEAD} ${row("AC do 22 kW", "--")}`), "Gremo na elektriko: optimised charging");
  if (Number(optimisedFree) !== second.ac.fee.after_minutes || eur(optimisedFee!) !== second.ac.fee.per_minute)
    throw new Error("Gremo na elektriko: optimised charging has other fees");
  return [
    tariff({ id: "gremo-registered", provider: "gremo", name: "Registrirani uporabniki", kind: "registered" }, url, terms("registered")),
    tariff({ id: "gremo-adhoc", provider: "gremo", name: "Neregistrirani uporabniki", kind: "adhoc" }, url, terms("adhoc")),
    tariff({ id: "gremo-optimised", provider: "gremo", name: "Optimizirano polnjenje", kind: "registered" }, url, {
      valid_from, base_fee: null,
      energy: [exact(optimised!, { ...AC, session_fee: second.start.ac, location: second.location })],
      blocking_fee: { status: "applies", rules: [rules[0]!] },
      notes: "Only at selected stations of zone 2. The charging power is limited at peak times and when the grid is under heavy load.",
    }),
  ];
}

export const gremo = provider("gremo", "Gremo na elektriko (Elektro Ljubljana)", [url], (html) => parseGremo(html!));
