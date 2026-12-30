import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { AC, cents, find, pageText, parseAmount, type Provider } from "../../util.ts";
import { DC, exact, from, range, simple, tariff } from "./common.ts";

/** Operators that state their prices on their own website */

const ignitisUrl = "https://ignitison.lt/kainos";
const ignitisPlansUrl = "https://ignitison.lt/prenumerata";

export function parseIgnitis(priceHtml: string, planHtml: string): ParsedTariff[] {
  const text = pageText(priceHtml);
  const [slowMax, slowLow, slowHigh, fastMin, fastMax, fastLow, fastHigh, ultraMin, ultraLow, ultraHigh] = find(text, new RegExp(
    String.raw`Lėtas įkrovimas Stotelės galia iki (\d+) kW nuo-iki (\d,\d+)-(\d,\d+) €/kWh .{0,40}` +
    String.raw`Greitas įkrovimas Stotelės galia (\d+)–(\d+) kW nuo-iki (\d,\d+)-(\d,\d+) €/kWh .{0,40}` +
    String.raw`Itin greitas įkrovimas Stotelės galia nuo (\d+) kW nuo-iki (\d,\d+)-(\d,\d+) €/kWh`), "Ignitis ON: prices");
  find(text, /(Pateiktos įkrovimo kainos galioja tik „Ignitis ON“ stotelėse\. .{0,200}Kainos nurodytos su PVM)/, "Ignitis ON: scope and VAT");
  const [free, fee] = find(text,
    /Jei automobilis lieka prijungtas, po (\d+) min\. DC ir HPC jungtims taikomas (\d,\d+ Eur)\/min\. mokestis\. Mokestis netaikomas AC jungtims/, "Ignitis ON: blocking fee");
  const blocking_fee = { status: "applies" as const, rules: [
    { ...DC, per_minute: parseAmount(fee!.replace("Eur", "EUR")), after_minutes: Number(free), after_charging: true as const, max: null },
  ] };
  const energy = (discount = 0) => {
    const between = (low: string, high: string, rule: Parameters<typeof range>[2]) =>
      range(cents(parseAmount(`${low} €`) - discount), cents(parseAmount(`${high} €`) - discount), rule);
    return [
      between(slowLow!, slowHigh!, { current: "AC", power_kw: { up_to: Number(slowMax) } }),
      between(fastLow!, fastHigh!, { ...DC, power_kw: { at_least: Number(fastMin), up_to: Number(fastMax) } }),
      between(ultraLow!, ultraHigh!, { ...DC, power_kw: { at_least: Number(ultraMin) } }),
    ];
  };

  const plans = pageText(planHtml);
  const terms = "Galioja tik Lietuvoje Galioja 1 kalendorinį mėnesį Automatinis pratęsimas Negalioja partnerių stotelėse";
  const [fixedFee, fixed] = find(plans, new RegExp(
    String.raw`Planas Fiksuotas (\d+,\d+ €)/mėn Kaip užsisakyti šį planą\? Fiksuota įkrovimo kaina – (\d,\d+ €/kWh) ${terms}`), "Ignitis ON: plan Fiksuotas");
  const [flexibleFee, discount] = find(plans, new RegExp(
    String.raw`Planas Lankstus (\d+,\d+ €)/mėn Kaip užsisakyti šį planą\? (\d,\d+ €/kWh) nuolaida ${terms}`), "Ignitis ON: plan Lankstus");
  const notes = "The price depends on the station. Stations of partners have their own prices. Local parking fees may apply.";
  const plan = "For private customers only. Not at the stations of partners.";
  return [
    tariff({ id: "ignitis-on-standard", provider: "ignitis-on", name: "Ignitis ON", kind: "registered" }, ignitisUrl, {
      energy: energy(), blocking_fee, notes: `${notes} The page does not say whether payment without registration costs the same.`,
    }),
    tariff({ id: "ignitis-on-fiksuotas", provider: "ignitis-on", name: "Fiksuotas", kind: "subscription" }, ignitisPlansUrl, {
      base_fee: { amount: parseAmount(fixedFee!), per: "month" }, energy: [exact(fixed!, {})], blocking_fee, notes: plan,
    }),
    tariff({ id: "ignitis-on-lankstus", provider: "ignitis-on", name: "Lankstus", kind: "subscription" }, ignitisPlansUrl, {
      base_fee: { amount: parseAmount(flexibleFee!), per: "month" }, energy: energy(parseAmount(discount!)), blocking_fee,
      notes: `${plan} Calculated from the stated discount of ${parseAmount(discount!)} €/kWh on the regular price, which depends on the station.`,
    }),
  ];
}

export const ignitis: Provider = {
  id: "ignitis-on", name: "Ignitis ON", url: ignitisUrl,
  load: async (fetchText) => parseIgnitis(await fetchText(ignitisUrl, "lt"), await fetchText(ignitisPlansUrl, "lt")),
};

const eldriveUrl = "https://eldrive.eu/lt-lt/pricing";

export function parseEldrive(html: string): ParsedTariff[] {
  const text = pageText(html);
  const vat = String.raw`\*Kainos nurodytos su PVM`;
  const [ac, dcMin, dcMax, dc] = find(text, new RegExp(
    String.raw`Įkrovimo tarifus galite rasti Eldrive Lithuania programėlėje Standartinės AC įkrovimo stotelės iki 22 kW (\d,\d+ €/kWh) ${vat} ` +
    String.raw`Greitosios DC įkrovimo stotelės nuo (\d+) iki (\d+) kW nuo (\d,\d+ €/kWh) ${vat}`), "Eldrive: prices");
  const [days, kwh] = find(text,
    /Prenumerata galioja (\d+) dienų nuo aktyvavimo\. Nuolaida taikoma iki (\d+) kWh įkrovimo per šį laikotarpį, vėliau taikomi standartiniai tarifai\./, "Eldrive: terms of the plans");
  const plan = (name: string) => {
    const [fee, planAc, planDc] = find(text, new RegExp(
      String.raw`Eldrive ${name} – (\d+,\d+ €)/mėn\. AC – (\d,\d+ €/kWh) DC – (\d,\d+ €/kWh) ${vat}`), `Eldrive: plan ${name}`);
    return tariff({ id: `eldrive-${name.toLowerCase()}`, provider: "eldrive", name: `Eldrive ${name}`, kind: "subscription" }, eldriveUrl, {
      base_fee: { amount: parseAmount(fee!), per: "month" }, energy: [exact(planAc!, { current: "AC" }), exact(planDc!, DC)],
      notes: `Valid for ${days} days, for up to ${kwh} kWh. After that the regular prices apply.`,
    });
  };
  return [
    tariff({ id: "eldrive-app", provider: "eldrive", name: "Eldrive", kind: "registered" }, eldriveUrl, {
      energy: [exact(ac!, AC), from(dc!, { ...DC, power_kw: { at_least: Number(dcMin), up_to: Number(dcMax) } })],
      notes: "The page refers to the app for the price of a station and does not state a price without registration.",
    }),
    plan("SMART"), plan("PRO"),
  ];
}

export const eldrive = simple("eldrive", "Eldrive", eldriveUrl, parseEldrive);

const elektrumUrl = "https://www.elektrum.lt/lt/elektrum-drive/kainos";

export function parseElektrum(html: string): ParsedTariff[] {
  const text = pageText(html);
  const price = String.raw`(\d,\d+)(?:–(\d,\d+))? Eur/kWh`;
  const [acMax, acLow, acHigh, fastMin, fastMax, fastLow, fastHigh, ultraMin, ultraLow, ultraHigh] = find(text, new RegExp(
    String.raw`Nurodytos įkrovimo kainos gali skirtis priklausomai nuo lokacijos ar tuo metu galiojančių kainos pasiūlymų\. .{0,120}` +
    String.raw`Lėtas Iki (\d+) kW ${price} Greitas (\d+)–(\d+) kW ${price} Itin greitas (\d+) kW ${price} Mokėjimo būdai`), "Elektrum Drive: prices");
  const between = (low: string, high: string | undefined, rule: Parameters<typeof range>[2]) =>
    range(parseAmount(`${low} €`), parseAmount(`${high ?? low} €`), rule);
  return [tariff({ id: "elektrum-app", provider: "elektrum", name: "Elektrum Drive", kind: "registered" }, elektrumUrl, {
    energy: [
      between(acLow!, acHigh, { current: "AC", power_kw: { up_to: Number(acMax) } }),
      between(fastLow!, fastHigh, { ...DC, power_kw: { at_least: Number(fastMin), up_to: Number(fastMax) } }),
      between(ultraLow!, ultraHigh, { ...DC, power_kw: { at_least: Number(ultraMin) } }),
    ],
    notes: "Prices may differ by location and with current offers, so the lower end can be a temporary offer. The page does not mention VAT.",
  })];
}

export const elektrum = simple("elektrum", "Elektrum Drive", elektrumUrl, parseElektrum);

const eleportUrl = "https://eleport.com/lt/ikrovimas/";

export function parseEleport(html: string): ParsedTariff[] {
  const $ = cheerio.load(html);
  const tab = $('[role="tab"]').filter((_, e) => $(e).text().trim().startsWith("Lietuva"));
  const panel = $('[role="tabpanel"]').filter((_, e) => $(e).attr("aria-labelledby") === tab.attr("id"));
  if (tab.length !== 1 || panel.length !== 1) throw new Error("Eleport: prices for Lithuania not found unambiguously");
  const [acMax, ac, dcMax, dc, others] = find(pageText($.html(panel)),
    /^AC iki (\d+) kW (\d\.\d+ €\/kWh) DC\+ iki (\d+) kW (\d\.\d+ €\/kWh)\* Kainų išimtys\* .{0,300}Įkrovimo stotelės, kuriose taikomos kainų išimtys AC DC\+ (.*)$/, "Eleport: prices");
  const exceptions = [...others!.matchAll(/\d[.,]\d+ €\/kWh/g)].map((m) => parseAmount(m[0]));
  const lowest = Math.min(parseAmount(ac!), parseAmount(dc!));
  if (!exceptions.length || exceptions.some((p) => p < lowest)) throw new Error("Eleport: unexpected prices at the exceptions");
  return [tariff({ id: "eleport-app", provider: "eleport", name: "Eleport App", kind: "registered" }, eleportUrl, {
    energy: [from(ac!, { current: "AC", power_kw: { up_to: Number(acMax) } }), from(dc!, { ...DC, power_kw: { up_to: Number(dcMax) } })],
    notes: `Regular price. A few shopping centres listed on the page cost more, up to ${Math.max(...exceptions)} €/kWh. ` +
      "The page does not state a separate price without registration for Lithuania.",
  })];
}

export const eleport = simple("eleport", "Eleport", eleportUrl, parseEleport);

const lidlUrl = "https://www.lidl.lt/c/e-mobilumas/s10024740";

export function parseLidl(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [ac, dc] = find(text, /Elektromobilio įkrovimas 24\/7 AC: (\d,\d+ ?€\/kWh); DC: (\d,\d+ ?€\/kWh) Rezervuojama/, "Lidl: prices");
  find(text, /(Geriausias krovimosi kainas visada rasi „Lidl Plus“ programėlėje)/, "Lidl: note on the app");
  return [tariff({ id: "lidl-adhoc", provider: "lidl", name: "Elektromobilio įkrovimas", kind: "adhoc" }, lidlUrl, {
    energy: [exact(ac!, { current: "AC" }), exact(dc!, DC)],
    notes: "The Lidl Plus app can be cheaper, the page does not say by how much. Charging is limited to 3 hours (AC) or 1 hour (DC).",
  })];
}

export const lidl = simple("lidl", "Lidl", lidlUrl, parseLidl);
