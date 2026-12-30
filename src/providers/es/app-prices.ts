import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount } from "../../util.ts";
import { provider, tariff } from "./common.ts";

/** Operators that show their prices per kWh only in the app, but publish the subscription fees */

const endesaUrl = "https://www.endesaxway.com/es/es/nuestra-oferta/app-endesaxway-servicio-recarga/tarifas";

export function parseEndesa(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [fee, discount] = find(text,
    /Tarifa e-Smart Por sólo (\S+€)\/mes recarga en toda nuestra red con un (\d+)% de descuento sobre la tarifa e-Flex/, "Endesa X Way: e-Smart");
  find(text, /Tarifa e-Flex .{0,120}(Consulta los precios en la App)\./, "Endesa X Way: e-Flex without prices");
  find(text, /(Todos los precios mostrados incluyen los impuestos)/, "Endesa X Way: VAT");
  return [tariff({ id: "endesa-e-smart", provider: "endesa", name: "e-Smart", kind: "subscription" }, endesaUrl, {
    base_fee: { amount: parseAmount(fee!), per: "month" },
    energy: [],
    blocking_fee: { status: "unknown" },
    notes: `${discount} % off the prices without subscription (e-Flex), which are only shown in the app and depend on the time the session starts.`,
  })];
}

const zunderUrl = "https://www.zunder.com/suscripciones/";

export function parseZunder(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(Todos los precios con IVA incluido)/, "Zunder: VAT");
  find(text, /En España, .{0,30}(el precio exacto de cada punto lo ves en la app)/, "Zunder: prices in the app");
  return ["Easy", "Pro"].map((name) => {
    const [fee, credit] = find(text, new RegExp(String.raw`${name} (?:Recomendado )?(\S+ €)/mes Precio reducido por kWh (\d+)% de saldo en cada carga`), `Zunder: ${name}`);
    return tariff({ id: `zunder-${name.toLowerCase()}`, provider: "zunder", name, kind: "subscription" }, zunderUrl, {
      base_fee: { amount: parseAmount(fee!), per: "month" },
      energy: [],
      blocking_fee: { status: "unknown" },
      notes: `Reduced prices per kWh that differ per station and are only shown in the app, plus ${credit} % of each payment as credit.`,
    });
  });
}

export const endesa = provider("endesa", "Endesa X Way", [endesaUrl], parseEndesa);
export const zunder = provider("zunder", "Zunder", [zunderUrl], parseZunder);
