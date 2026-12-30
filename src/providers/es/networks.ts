import type { FeeRule, ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount } from "../../util.ts";
import { energy, provider, tariff } from "./common.ts";

const accionaUrl = "https://recarga.acciona.com/es";

export function parseAcciona(html: string): ParsedTariff[] {
  const [slow, fast] = find(pageText(html), new RegExp(
    String.raw`TARIFAS VE Elige tu tarifa según la potencia del punto Precio de energía con IVA incluido\. ` +
    String.raw`Carga lenta .{0,80}Tarifa disponible en cargadores de hasta 22 kW de potencia\. (\S+ €/kWh) .{0,250}` +
    String.raw`Carga rápida .{0,80}Tarifa disponible en cargadores de más de 22 kW de potencia\. (\S+ €/kWh) `), "ACCIONA: prices");
  return [tariff({ id: "acciona-app", provider: "acciona", name: "Tarifas VE", kind: "registered" }, accionaUrl, {
    base_fee: null,
    energy: [energy(slow!, { power_kw: { up_to: 22 } }), energy(fast!, { power_kw: { over: 22 } })],
    blocking_fee: { status: "unknown" },
    notes: "Payment with the app of ACCIONA.",
  })];
}

const eranovumUrl = "https://eranovum.energy/es/nuestras-tarifas/";

export function parseEranovum(html: string): ParsedTariff[] {
  // The page continues with other countries, whose prices must not be used.
  const [text] = find(pageText(html), /Nuestros precios (España .*?) Bélgica Potencia/, "Eranovum: prices for Spain");
  const [from, to, from2, to2] = find(text!, /^España Potencia Horario solar \((\d\d:00) - (\d\d:00)\) Horario nocturno \((\d\d:00) - (\d\d:00)\) AC/, "Eranovum: time windows");
  if (from !== to2 || to !== from2) throw new Error("Eranovum: time windows do not cover the day");
  const rows = ([
    ["AC ≤ 22 kW", { current: "AC", power_kw: { up_to: 22 } }],
    ["DC 30 kW", { current: "DC", power_kw: { at_least: 30, up_to: 30 } }],
    ["DC 50 - 90 kW", { current: "DC", power_kw: { at_least: 50, up_to: 90 } }],
    ["DC 100 - 149 kW", { current: "DC", power_kw: { at_least: 100, below: 150 } }],
    ["DC ≥ 150 kW", { current: "DC", power_kw: { at_least: 150 } }],
  ] as const).flatMap(([label, rule]) => {
    const [day, night] = find(text!, new RegExp(String.raw` ${label} (\S+ €/kWh) (\S+ €/kWh)`), `Eranovum: ${label}`);
    return [energy(day!, { ...rule, time: { from: from!, to: to! } }), energy(night!, { ...rule, time: { from: from2!, to: to2! } })];
  });
  if (text!.match(/€\/kWh/g)!.length !== rows.length) throw new Error("Eranovum: unknown price row");

  const [busy, busyFee, quiet, quietFee, dc, dcFee] = find(text!, new RegExp(
    String.raw`Tasas de penalización después de haber finalizado la sesión de carga: ` +
    String.raw`Hasta 22kW \(Sin penalización de 12:00 de la noche a 8:00 de la mañana\) : ` +
    String.raw`– Estaciones de Alta Ocupación: (\d+)min de cortesía, después (\S+€)/min ` +
    String.raw`– Estaciones de Baja Ocupación: (\d+)min de cortesía, después (\S+€)/min ` +
    String.raw`Desde 30kW: – DC: (\d+)min de cortesía, después: (\S+€)/min`), "Eranovum: idle fee");
  if (busyFee !== quietFee) throw new Error("Eranovum: idle fee depends on the station");
  find(text!, /(Estos precios son exclusivos para usuarios de la aplicación de Eranovum\.)/, "Eranovum: app only");
  return [tariff({ id: "eranovum-app", provider: "eranovum", name: "App Eranovum", kind: "registered" }, eranovumUrl, {
    base_fee: null,
    energy: rows,
    blocking_fee: { status: "applies", rules: [
      { current: "AC", per_minute: parseAmount(busyFee!), after_minutes: Number(busy), after_charging: true, max: null, time: { from: "08:00", to: "00:00" } },
      { current: "DC", per_minute: parseAmount(dcFee!), after_minutes: Number(dc), after_charging: true, max: null },
    ] },
    notes: `The AC idle fee starts after ${busy} minutes at busy stations and after ${quiet} minutes at the others. The page does not mention VAT.`,
  })];
}

const endollaUrl = "https://endolla.barcelona/es/tarifes";

export function parseEndolla(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, new RegExp(
    String.raw`Tarifas Modalidad Subscripción Imatge (Normal De 3,6kW a 7,2kW Aparcamientos BSM \+ motos calle ` +
    String.raw`Imatge Semirrápida De 7,3kW a 22kW Calle Imatge Rápida De 50kW a 160kW Calle Imatge Ultrarrápida A partir de 161 kW) `), "Endolla: columns");
  find(text, /(Precios con IVA incluido)/, "Endolla: VAT");
  const bands = [{ up_to: 7.2 }, { over: 7.2, up_to: 22 }, { at_least: 50, up_to: 160 }, { over: 160 }];
  const kwh = String.raw`(\S+ €/kWh) (\S+ €/kWh) (\S+ €/kWh) (\S+ €/kWh) `;
  const oneOff = find(text, new RegExp(`Pago por uso EndollaOne - ${kwh}`), "Endolla: EndollaOne");
  const [fee, ...vehicles] = find(text, new RegExp(String.raw`Subscripción Endolla Vehículos (\S+ €)/mes ${kwh}`), "Endolla: subscription");

  const overtime = find(text, /Tarifa por exceso de tiempo - - (\S+ €)\/min (\S+ €)\/min (\S+ €)\/min /, "Endolla: fee for overtime");
  const [semi, fast, ultra, grace] = [
    ...find(text, /Tiempo máximo de estacionamiento - Aparcamientos BSM: mientras dure la carga\. Motos calle: \d+h (\d+)h (\d+)h (\d+) min /, "Endolla: maximum time"),
    ...find(text, /Se establece un periodo de gracia de (\d+) minutos\. Una vez finalizado, se cobrará la tarifa por exceso de tiempo/, "Endolla: grace period"),
  ].map(Number);
  const limits = [semi! * 60, fast! * 60, ultra!];
  const terms = (prices: string[]) => ({
    energy: prices.map((p, i) => energy(p, { power_kw: bands[i]! })),
    blocking_fee: { status: "applies" as const, rules: overtime.map((f, i): FeeRule => (
      { power_kw: bands[i + 1]!, per_minute: parseAmount(f), after_minutes: limits[i]! + grace!, max: null })) },
    notes: `The fee applies on the street after the maximum time plus ${grace} minutes of grace. Up to 7.2 kW: car parks of BSM and motorcycles.`,
  });
  return [
    tariff({ id: "endolla-one", provider: "endolla", name: "EndollaOne", kind: "adhoc" }, endollaUrl, { base_fee: null, ...terms(oneOff) }),
    tariff({ id: "endolla-vehicles", provider: "endolla", name: "Subscripción Endolla Vehículos", kind: "subscription" }, endollaUrl,
      { base_fee: { amount: parseAmount(fee!), per: "month" }, ...terms(vehicles) }),
  ];
}

export const acciona = provider("acciona", "ACCIONA", [accionaUrl], parseAcciona);
export const eranovum = provider("eranovum", "Eranovum", [eranovumUrl], parseEranovum);
export const endolla = provider("endolla", "Endolla Barcelona", [endollaUrl], parseEndolla);
