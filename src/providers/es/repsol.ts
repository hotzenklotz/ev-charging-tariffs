import type { ParsedTariff } from "../../schema.ts";
import { AC, DC_FROM_150, find, pageText } from "../../util.ts";
import { energy, provider, tariff } from "./common.ts";

const url = "https://www.repsol.es/particulares/vehiculos/movilidad-electrica/pago-por-recarga/";
const speedsUrl = "https://www.repsol.es/particulares/asesoramiento-consumo/recarga-electrica/";

/** The price page only names the speeds, an article of Repsol says which power they stand for. */
export function parseRepsol(html: string, speedsHtml: string): ParsedTariff[] {
  const text = pageText(html), speeds = pageText(speedsHtml);
  const prices = find(text,
    /Conoce nuestras tarifas: Recarga normal ?: (\S+ €\/kWh) Recarga rápida ?: ((?:desde )?\S+ €\/kWh) Recarga ultrarrápida ?: ((?:desde )?\S+ €\/kWh)/,
    "Repsol: prices");
  const own = find(text,
    /Los precios de los puntos de recarga de Repsol son: Motos: \S+ €\/kWh Recarga de coches normal: (\S+ €\/kWh) Recarga de coches rápida: ((?:desde )?\S+ €\/kWh) Recarga de coches ultrarrápida: ((?:desde )?\S+ €\/kWh)/,
    "Repsol: prices at own stations");
  if (prices.join() !== own.join()) throw new Error("Repsol: contradictory prices");
  find(speeds, /22 kW: potencia (máxima habitual en AC)/, "Repsol: power of normal charging");
  find(speeds, /(carga rápida utiliza corriente continua \(DC\) con una potencia de al menos 50 kW)/, "Repsol: power of fast charging");
  find(speeds, /(carga ultrarrápida .{0,150}Se realiza con cargadores de 150 kW hasta 350 kW o más, en corriente continua)/, "Repsol: power of ultra-fast charging");
  return [tariff({ id: "repsol-waylet", provider: "repsol", name: "Pago por recarga", kind: "registered" }, url, {
    base_fee: null,
    energy: [
      energy(own[0]!, AC),
      energy(own[1]!, { current: "DC", power_kw: { at_least: 50, below: 150 } }),
      energy(own[2]!, DC_FROM_150),
    ],
    blocking_fee: { status: "unknown" },
    notes: "Payment with the Waylet app. The page does not mention VAT.",
  })];
}

export const repsol = provider("repsol", "Repsol", [url, speedsUrl], parseRepsol);
