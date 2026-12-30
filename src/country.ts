/**
 * Countries covered, by ISO 3166-1 code in lower case. `german_name` is how the German pages of operators
 * that are active in several countries call them. All countries share the UTC offset of Berlin, `resolve.ts` relies on that.
 */
export const COUNTRIES = {
  de: { german_name: "Deutschland", currency: "EUR", timezone: "Europe/Berlin" },
  at: { german_name: "Österreich", currency: "EUR", timezone: "Europe/Vienna" },
  be: { german_name: "Belgien", currency: "EUR", timezone: "Europe/Brussels" },
  ch: { german_name: "Schweiz", currency: "CHF", timezone: "Europe/Zurich" },
  cz: { german_name: "Tschechien", currency: "CZK", timezone: "Europe/Prague" },
  dk: { german_name: "Dänemark", currency: "DKK", timezone: "Europe/Copenhagen" },
  fr: { german_name: "Frankreich", currency: "EUR", timezone: "Europe/Paris" },
  lu: { german_name: "Luxemburg", currency: "EUR", timezone: "Europe/Luxembourg" },
  nl: { german_name: "Niederlande", currency: "EUR", timezone: "Europe/Amsterdam" },
  pl: { german_name: "Polen", currency: "PLN", timezone: "Europe/Warsaw" },
} as const;

export type Country = keyof typeof COUNTRIES;
export const countryCodes = Object.keys(COUNTRIES) as [Country, ...Country[]];

/** `scale` is the rough value of 1 EUR, for plausibility checks only. `minor` are names for a hundredth. */
export const CURRENCIES = {
  EUR: { scale: 1, major: ["€", "Euro", "EUR"], minor: ["Cent", "ct"] },
  CHF: { scale: 1, major: ["CHF", "Fr."], minor: ["Rappen", "Rp."] },
  DKK: { scale: 7.5, major: ["DKK", "kr.", "kr"], minor: ["øre"] },
  PLN: { scale: 4.3, major: ["PLN", "zł"], minor: ["gr"] },
  CZK: { scale: 25, major: ["CZK", "Kč"], minor: [] },
} as const;

export type Currency = keyof typeof CURRENCIES;
export const currencyCodes = Object.keys(CURRENCIES) as [Currency, ...Currency[]];
