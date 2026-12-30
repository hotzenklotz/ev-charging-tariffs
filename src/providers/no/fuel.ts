import type { ParsedTariff } from "../../schema.ts";
import { find, pageText } from "../../util.ts";
import { exact, simple, tariff } from "./common.ts";

/** Fuel station chains */

const circlekUrl = "https://www.circlek.no/lading/ladepriser";

export function parseCircleK(html: string): ParsedTariff[] {
  const [extra, dropIn] = find(pageText(html),
    /Lyn og hurtiglading: Inntil 400 kW Registrert i Circle K extra (\d+\.\d+ kr) \/ kWt Drop-in: (\d+\.\d+ kr) \/ kWt/, "Circle K: prices");
  const energy = (price: string) => [exact(price, { current: "DC" })];
  return [
    tariff("circlek", "adhoc", "Drop-in", "adhoc", circlekUrl, { energy: energy(dropIn!) }),
    tariff("circlek", "extra", "Circle K extra", "registered", circlekUrl, {
      energy: energy(extra!), notes: "For members of the free Circle K extra programme, not for business customers.",
    }),
  ];
}

export const circlek = simple("circlek", "Circle K", circlekUrl, parseCircleK);

const st1Url = "https://st1.no/privat/produkter/lading";

export function parseSt1(html: string): ParsedTariff[] {
  const [price] = find(pageText(html),
    /Med Snarveien-appen betaler du nå kun (\d+,\d+ kr\/kWh)\. Prisen gjelder på alle St1s ladestasjoner i hele Norge - og prisen får du kun i Snarveien-appen\./,
    "St1: app price");
  return [tariff("st1", "app", "Snarveien-appen", "registered", st1Url, {
    energy: [exact(price!, {})],
    notes: "Only in the app. The page does not state the price for payment by card.",
  })];
}

export const st1 = simple("st1", "St1", st1Url, parseSt1);
