# Luxembourg

Prices incl. VAT. The public network Chargy (AC) and SuperChargy (DC) has no price of its own: every charging service
provider sets one. The two energy suppliers with public prices for it are listed as providers.

## Sources

| Provider | Page | Method |
|---|---|---|
| enodrive (Enovos) | [Tarife](https://www.enodrive.lu/de/tarife/): Chargy and SuperChargy, with and without an account | HTML |
| Bestcharge (Petro-Center) | [Article on the price change](https://petro-center.lu/de/ihr-bestcharge-ladetarif-sinkt-zum-1-juli/), found through the sitemap. A second article about prices needs review | HTML |
| Sudstroum | Latest item about charging prices in the [news](https://www.sudstroum.lu/en/documents-information/news/) | HTML |
| Lidl | [Bornes de recharge](https://www.lidl.lu/c/bornes-de-recharge/s10023344) | HTML |
| Q8 electric | [Tarifs](https://www.q8.lu/recharge-electrique/q8-electric-tarifs) | HTML |
| Electra | See `src/operators/electra.ts` | Data file |
| Shell Recharge | [Tarifs](https://www.shell.lu/recharge-electrique/tarifs-de-shell-recharge.html) | Data file of the page and the spreadsheet linked in it |

## Remarks

- Bestcharge and Sudstroum only announce changes in articles. If a new one is worded differently, the parser fails and the last known price stays.
- Bestcharge does not state a price for chargers below 50 kW.
- Sudstroum states the annual fee for energy customers only. It says that the app shows the rate of each station.
- The spreadsheet of Shell was last edited in February 2025, but is still the one shown on the page. It only covers chargers over 50 kW.
- Q8 does not distinguish AC and DC.
- None of the pages mentions a blocking fee or rules one out.

## Missing

| Operator | Reason |
|---|---|
| Tesla | Website rejects bots (403), prices differ per station |
| SWIO (Losch), TotalEnergies (also at Cactus) | No prices on the website pages checked, only in the app or per station |
| Aral pulse | No website for Luxembourg found, only second-hand prices |
| ALDI | No page about charging in the sitemap |
| Electris | Website only covers wallboxes |
| Eida, Diego | Websites could not be read (404 and no connection) |
| IONITY, Fastned, Allego | Luxembourg is not on their shared price page |

Third-party sources checked and not used: the [Eleport price report](https://eleport.com/price-report/) appears only about every six
months and already differs from the operator (Q8 0.64 instead of 0.68 €/kWh), the comparison of Paperjam is a single article from May 2026,
and ChargeCheck of the Klima-Agence relies on the price database of Chargeprice.
