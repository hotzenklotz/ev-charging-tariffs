/**
 * Countries covered, by ISO 3166-1 code in lower case. `german_name` is how the German pages of operators
 * that are active in several countries call them.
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
  es: { german_name: "Spanien", currency: "EUR", timezone: "Europe/Madrid" },
  fi: { german_name: "Finnland", currency: "EUR", timezone: "Europe/Helsinki" },
  gb: { german_name: "Großbritannien", currency: "GBP", timezone: "Europe/London" },
  gr: { german_name: "Griechenland", currency: "EUR", timezone: "Europe/Athens" },
  hu: { german_name: "Ungarn", currency: "HUF", timezone: "Europe/Budapest" },
  is: { german_name: "Island", currency: "ISK", timezone: "Atlantic/Reykjavik" },
  it: { german_name: "Italien", currency: "EUR", timezone: "Europe/Rome" },
  no: { german_name: "Norwegen", currency: "NOK", timezone: "Europe/Oslo" },
  pt: { german_name: "Portugal", currency: "EUR", timezone: "Europe/Lisbon" },
  se: { german_name: "Schweden", currency: "SEK", timezone: "Europe/Stockholm" },
  sk: { german_name: "Slowakei", currency: "EUR", timezone: "Europe/Bratislava" },
  bg: { german_name: "Bulgarien", currency: "EUR", timezone: "Europe/Sofia" },
  cy: { german_name: "Zypern", currency: "EUR", timezone: "Asia/Nicosia" },
  ee: { german_name: "Estland", currency: "EUR", timezone: "Europe/Tallinn" },
  hr: { german_name: "Kroatien", currency: "EUR", timezone: "Europe/Zagreb" },
  ie: { german_name: "Irland", currency: "EUR", timezone: "Europe/Dublin" },
  lt: { german_name: "Litauen", currency: "EUR", timezone: "Europe/Vilnius" },
  lv: { german_name: "Lettland", currency: "EUR", timezone: "Europe/Riga" },
  mt: { german_name: "Malta", currency: "EUR", timezone: "Europe/Malta" },
  ro: { german_name: "Rumänien", currency: "RON", timezone: "Europe/Bucharest" },
  si: { german_name: "Slowenien", currency: "EUR", timezone: "Europe/Ljubljana" },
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
  GBP: { scale: 0.87, major: ["£", "GBP"], minor: ["p"] },
  HUF: { scale: 390, major: ["HUF", "Ft"], minor: [] },
  ISK: { scale: 145, major: ["ISK", "kr.", "kr"], minor: [] },
  NOK: { scale: 11.5, major: ["NOK", "kr.", "kr"], minor: ["øre"] },
  RON: { scale: 5.1, major: ["RON", "lei", "Lei"], minor: ["bani"] },
  SEK: { scale: 11, major: ["SEK", "kr.", "kr"], minor: ["öre"] },
} as const;

export type Currency = keyof typeof CURRENCIES;
export const currencyCodes = Object.keys(CURRENCIES) as [Currency, ...Currency[]];
