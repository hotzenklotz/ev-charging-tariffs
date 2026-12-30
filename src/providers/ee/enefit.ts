import type { FeeRule } from "../../schema.ts";
import { find, pageText, parseAmount } from "../../util.ts";
import { exact, simple, tariff } from "./common.ts";

const url = "https://www.enefit.ee/et/era/avalik-laadimine";

const PRICE = String.raw`(\S+ €/kWh)`;
const DAY_NIGHT = String.raw`Päeval \((\d\d:\d\d)–(\d\d:\d\d)\): ${PRICE} Öösel \((\d\d:\d\d)–(\d\d:\d\d)\): ${PRICE}`;

export function parseEnefit(html: string) {
  // The prices at Eleport stations follow further down and are roaming.
  const [own] = find(pageText(html), /soodsamad laadimishinnad (Laadija võimsusega kuni .*?Kõik hinnad sisaldavad käibemaksu\.).* Eleport hinnad Laadija võimsusega/, "Enefit: price list");
  const block = (label: string, nightRule: string) => {
    const [kw, ...m] = find(own!, new RegExp(
      String.raw`Laadija võimsusega ${label} (\d+) kW Registreeritud kasutajale: ${DAY_NIGHT} ` +
      String.raw`Registreerimata kasutajale: ${PRICE} \(hind on päeval ja öösel sama\) Enefiti 10% soodustusega ?: ${DAY_NIGHT} ` +
      String.raw`Ajatariif: pärast (\d+) minuti möödumist (\S+ €)/min${nightRule} (?:Laadija|Kõik)`), `Enefit: prices ${label}`);
    const prices = (from: number) => {
      const [dayFrom, dayTo, day, nightFrom, nightTo, night] = m.slice(from, from + 6) as [string, string, string, string, string, string];
      if (dayFrom !== nightTo || dayTo !== nightFrom) throw new Error("Enefit: day and night do not cover the whole day");
      return { day, night, daytime: { from: dayFrom, to: dayTo }, nighttime: { from: nightFrom, to: nightTo } };
    };
    return { kw: Number(kw), registered: prices(0), adhoc: m[6]!, discount: prices(7), after: Number(m[13]), fee: parseAmount(m[14]!) };
  };
  const slow = block("kuni", String.raw`\. Registreeritud kasutajatel öösel ajatariif ei rakendu\.`);
  const fast = block("üle", "");
  if (slow.kw !== fast.kw) throw new Error("Enefit: gap between the power classes");
  const [SLOW, FAST] = [{ power_kw: { up_to: slow.kw } }, { power_kw: { over: fast.kw } }];
  const [minimum] = find(pageText(html), /Minimaalne tasumisele kuuluv summa on (\S+ €) ühe laadimissessiooni eest/, "Enefit: minimum charge");

  const dayNight = (kind: "registered" | "discount") => [[slow, SLOW], [fast, FAST]].flatMap(([b, rule]) => {
    const p = (b as typeof slow)[kind];
    return [exact(p.day, { ...rule as typeof SLOW, time: p.daytime }), exact(p.night, { ...rule as typeof SLOW, time: p.nighttime })];
  });
  const fees = (slowRule: Pick<FeeRule, "time">) => ({ status: "applies" as const, rules: [
    { ...SLOW, per_minute: slow.fee, after_minutes: slow.after, max: null, ...slowRule },
    { ...FAST, per_minute: fast.fee, after_minutes: fast.after, max: null },
  ] });
  const notes = `At least ${parseAmount(minimum!)} € per session.`;
  const day = { time: slow.registered.daytime };
  return [
    tariff({ id: "enefit-registered", provider: "enefit", name: "Registreeritud kasutaja", kind: "registered" }, url,
      { energy: dayNight("registered"), blocking_fee: fees(day), notes }),
    tariff({ id: "enefit-adhoc", provider: "enefit", name: "Registreerimata kasutaja", kind: "adhoc" }, url,
      { energy: [exact(slow.adhoc, SLOW), exact(fast.adhoc, FAST)], blocking_fee: fees({}), notes: `${notes} Also applies to payment at the terminal.` }),
    tariff({
      id: "enefit-customer", provider: "enefit", name: "Enefiti 10% soodustus", kind: "registered",
      eligibility: { type: "energy_contract", description: "Customers with an electricity contract or a home or business charger from Enefit" },
    }, url, { energy: dayNight("discount"), blocking_fee: fees(day), notes }),
  ];
}

export const enefit = simple("enefit", "Enefit", url, parseEnefit);
