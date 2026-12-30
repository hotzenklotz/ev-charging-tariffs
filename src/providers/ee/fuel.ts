import { cents, find, pageText, parseAmount, parsePrice } from "../../util.ts";
import type { EnergyPrice } from "../../schema.ts";
import { exact, simple, tariff } from "./common.ts";

/** Fuel station chains */

const alexelaUrl = "https://www.alexela.ee/et/e-mobiilsus-avalik-laadimine";

export function parseAlexela(html: string) {
  const text = pageText(html);
  find(text, /(Laadimistariifid rakenduvad kõikidele klientidele, kes kasutavad laadimiseks Alexela äppi, maksekaarti või kinkekaarti\.)/, "Alexela: who can use the tariff");
  const [slowKw, midKw, slow, mid, fast, midFee, midAfter, fastFee, fastAfter] = find(text, new RegExp(
    String.raw`Kuni (\d+) kW Kuni (\d+) kW Kuni \d+ kW Tariif \(€/kWh\) (\S+) (\S+) (\S+) ` +
    String.raw`Ajatariif - arvestus alates (\S+ €)/min (\d+) minutist (\S+ €)/min (\d+) minutist Üleminek`), "Alexela: prices");
  const [MID, FAST] = [{ power_kw: { over: Number(slowKw), up_to: Number(midKw) } }, { power_kw: { over: Number(midKw) } }];
  const range = (price: string, rule: Pick<EnergyPrice, "power_kw">) => ({ ...parsePrice(`${price} €`), ...rule });
  return [tariff({ id: "alexela-app", provider: "alexela", name: "Tariifilepinguga", kind: "registered" }, alexelaUrl, {
    energy: [range(slow!, { power_kw: { up_to: Number(slowKw) } }), range(mid!, MID), range(fast!, FAST)],
    blocking_fee: { status: "applies", rules: [
      { ...MID, per_minute: parseAmount(midFee!), after_minutes: Number(midAfter), max: null },
      { ...FAST, per_minute: parseAmount(fastFee!), after_minutes: Number(fastAfter), max: null },
    ] },
    notes: `With the app, payment card or gift card. The price depends on location, time, occupancy and the electricity price. No time fee is stated up to ${slowKw} kW. The page does not mention VAT.`,
  })];
}

const terminalUrl = "https://terminalenergia.ee/elekter/avalik-laadimine/";

export function parseTerminal(html: string) {
  const text = pageText(html);
  const [acKw, midKw, ac, mid, fast, acFee, midFee, fastFee, acAfter, midAfter, fastAfter, nightFrom, nightTo, evening] = find(text, new RegExp(
    String.raw`Laadimistariifid Kuni (\d+) kW\* Kuni (\d+) kW Alates \d+ kW Laadimistariif (\S+ €/kWh)\*\* (\S+ €/kWh) (\S+ €/kWh) ` +
    String.raw`Ajatariif (\S+ €)/min (\S+ €)/min (\S+ €)/min • arvestus alates (\d+) minutist (\d+) minutist (\d+) minutist ` +
    String.raw`• arvestus peatub E-P (\d+:\d\d) – (\d+:\d\d)\*\*\* - - .*? \*\*\* alustades laadimist pärast (\d+:\d\d) ajatariif ei rakendu Soodustused`), "Terminal: prices");
  const [parking] = find(text, /\*\* Ülemiste City parkimismajades ja parklates \(kuni 22kW laadijates\) hind (\S+ €\/kWh)/, "Terminal: Ülemiste City");
  const [regular, kwh, more] = find(text,
    /Püsikliendile -(\d+) s\/kWh Laadides ühes kalendrikuus vähemalt (\d+) kWh kehtib soodustus -(\d+) s\/kWh/, "Terminal: discount for regular customers");
  const AC = { power_kw: { up_to: Number(acKw) } };
  const MID = { power_kw: { over: Number(acKw), up_to: Number(midKw) } };
  const FAST = { power_kw: { over: Number(midKw) } };
  const hhmm = (time: string) => time.padStart(5, "0");

  const plan = (suffix: string, name: string, kind: "adhoc" | "registered", discount: number, notes: string, customers?: string) => tariff({
    id: `terminal-${suffix}`, provider: "terminal", name, kind,
    ...(customers ? { eligibility: { type: "energy_contract", description: customers } } : {}),
  }, terminalUrl, {
    energy: ([[ac!, AC], [mid!, MID], [fast!, FAST]] as const).map(([price, rule]) => exact(cents(parseAmount(price) - discount / 100), rule)),
    blocking_fee: { status: "applies", rules: [
      {
        ...AC, per_minute: parseAmount(acFee!), after_minutes: Number(acAfter), max: null,
        time: { from: hhmm(nightTo!), to: hhmm(nightFrom!) }, session_start: { from: "00:00", to: hhmm(evening!) },
      },
      { ...MID, per_minute: parseAmount(midFee!), after_minutes: Number(midAfter), max: null },
      { ...FAST, per_minute: parseAmount(fastFee!), after_minutes: Number(fastAfter), max: null },
    ] },
    notes: `${notes}In the car parks of Ülemiste City AC costs ${cents(parseAmount(parking!) - discount / 100)} €/kWh. The page does not mention VAT.`,
  });
  const energyPlan = (name: string) => {
    const [discount] = find(text, new RegExp(String.raw`Energiapakett ${name} -(\d+) s/kWh Pakkumine kehtib kõigile ${name} paketi klientidele`), `Terminal: discount ${name}`);
    return plan(name.toLowerCase(), `Energiapakett ${name}`, "registered", Number(discount), `${discount} cents off the general price. `, `Customers with the electricity package ${name}`);
  };
  return [
    plan("adhoc", "Laadimistariif", "adhoc", 0, ""),
    plan("regular", "Püsiklient", "registered", Number(regular),
      `${regular} cents off the general price, ${more} cents in the month after charging at least ${kwh} kWh. `),
    energyPlan("Nupukas"), energyPlan("Pro"),
  ];
}

export const alexela = simple("alexela", "Alexela", alexelaUrl, parseAlexela);
export const terminal = simple("terminal", "Terminal", terminalUrl, parseTerminal);
