import type { ParsedTariff } from "../../schema.ts";
import { cents, parseAmount, parsePrice } from "../../util.ts";
import { find, frenchText, provider, tariff } from "./common.ts";

const url = "https://services.totalenergies.fr/particuliers/energies-vehicules/electrique-rechargeable/pourquoi-choisir-electrique-totalenergies";
const zenUrl = "https://chargeplus.totalenergies.com/fr/optionzen/";

export function parseTotalEnergies(html: string, zenHtml: string): ParsedTariff[] {
  const [slowMin, slowMax, fastMin, fastMax] = find(frenchText(html),
    /Prix de la recharge \(\)\* Price \(incl\. taxes\)\* de (\S+€ \/ kWh) à (\S+€ \/ kWh) \(jusqu’à 50 kW\) de (\S+€ \/ kWh) à (\S+€ \/ kWh) \(supérieur à 50 kW\)/,
    "TotalEnergies: prices");
  const [minutes, fee] = find(frenchText(html),
    /au-delà de (\d+) minutes consécutives de connexion à une borne, des frais d’occupation de (\d+,\d+ €) \/ minute/, "TotalEnergies: idle fee");
  const [zenFee, discount] = find(frenchText(zenHtml),
    /« Option ZEN » à (\d+,\d+€)\/mois, sans engagement.{0,40}La remise de (\d+)% sera applicable immédiatement sur le prix public de la recharge effectuée sur les bornes haute puissance \(d’au moins 50kW\) à la marque TotalEnergies/,
    "TotalEnergies: Zen option");

  const slow = { ...parsePrice(`${slowMin} – ${slowMax}`), power_kw: { up_to: 50 } };
  const fast = { ...parsePrice(`${fastMin} – ${fastMax}`), power_kw: { over: 50 } };
  const off = (price: number) => cents(price * (1 - Number(discount) / 100));
  const blocking_fee = {
    status: "applies" as const, rules: [{ per_minute: parseAmount(fee!), after_minutes: Number(minutes), max: null }],
  };
  return [
    tariff({ id: "totalenergies-adhoc", provider: "totalenergies", name: "Prix public", kind: "adhoc" }, url, {
      base_fee: null, energy: [slow, fast], blocking_fee,
      notes: "Prices at TotalEnergies service stations, a few stations deviate.",
    }),
    tariff({ id: "totalenergies-zen", provider: "totalenergies", name: "Charge+ option Zen", kind: "subscription" }, zenUrl, {
      base_fee: { amount: parseAmount(zenFee!), per: "month" },
      energy: [slow, { ...fast, price: off(fast.price), price_max: off(fast.price_max!) }],
      blocking_fee,
      notes: `${discount} % off the public price at high power chargers, rounded. Also applies at exactly 50 kW. Not in Corsica.`,
    }),
  ];
}

export const totalenergies = provider("totalenergies", "TotalEnergies", [url, zenUrl], parseTotalEnergies);
