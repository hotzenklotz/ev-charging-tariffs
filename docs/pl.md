# Poland

Prices in PLN incl. 23 % VAT, checked on 2026-12-30.

| Provider | Page | Method |
|---|---|---|
| GreenWay | <https://greenwaynetwork.com/pl/cennik/> | Provider's website, from HTML. During promotions the crossed out regular price |
| ORLEN Charge | <https://orlencharge.pl/cennik/> | Provider's website, from HTML. Column with the regular price, not the promotion. Also covers the former Energa stations in the app |
| Kaufland | <https://sklep.kaufland.pl/uslugi/stacje-ladowania.html> | Provider's website, from HTML |
| MOYA energia | <https://moya-energia.pl/dla-ciebie/>, <https://pakietyev.moya-energia.pl/> | Provider's website, from HTML. Terminal and packages are calculated from the stated surcharge and discounts |
| Budimex Mobility | <https://budimexmobility.pl/stacje-ladowania/>, <https://budimexmobility.pl/noca-ladujesz-taniej/> | Provider's website, from HTML. Prices per power class from the announcement, as long as its highest prices match the price page |
| TAURON (Tanie Ładowanie) | <https://www.tauron.pl/dla-domu/elektromobilnosc/tanie-ladowanie> | Provider's website, from HTML. The next season is a second version |
| Eleport | <https://eleport.com/pl/ladowanie/> | Provider's website, from HTML |
| Enefit | <https://www.enefit.pl/pl/ladowanie-samochodow-elektrycznych/laduj-sie-z-enefit> | Provider's website, from HTML. Ad hoc is calculated from the stated surcharge |
| Polenergia eMobility | <https://polenergia-emobility.pl/siec-ogolnodostepnych-stacji-ladowania/> | Provider's website, from the text in the SVG table |
| Lidl, ChargeEuropa, Tesla Supercharger | <https://stacjeladowaniapojazdow.pl/cennik/lidl>, <https://stacjeladowaniapojazdow.pl/cennik/charge-polska>, <https://stacjeladowaniapojazdow.pl/cennik/tesla> | Third party: median of the prices the operator reported to the public register EIPA |
| IONITY, Allego | see `src/operators` | Provider's website, from HTML |
| Powerdot | `src/operators/manual/powerdot.json` | Manual (`robots.txt` excludes `/*/tariffs` and EIPA data is from 2024) |

The register page is updated daily. The parser fails if it is older than 14 days, or if the operator has not reported prices for 180 days.
Its terms allow using the EIPA data (prices, operators), but not copying the whole station database. Only three pages are read per day.

## Missing

- **Powerdot:** robots.txt excludes the tariff pages (`/*/tariffs`), prices differ per station, and the last report to EIPA is from 2024.
- **Tesla membership and dynamic prices:** tesla.com answers with 403; only the EIPA median without subscription is included.
- **EKOEN:** dynamic prices per station that change during the day, no national price or range.
- **TAURON without subscription:** dynamic prices, not found on the website.
- **Shell Recharge:** no prices found on shell.pl, the app for private customers has been discontinued according to the press.
- **NOXO:** price list only as PDF. Sources disagree on DC prices (3.19 or 3.39 PLN/kWh).
- **ChargeIn:** no website with prices found. Sources disagree (DC 1.99 or 2.39 PLN/kWh), perhaps because of opening offers at new stations.
- **Elocity:** app for the stations of many owners who set their own prices.
- **Energa, PGE, Enea:** Energa refers to ORLEN Charge. PGE and Enea were not examined further, they are not among the larger networks in the comparisons used.
- **bp pulse, GO+EAuto:** bp.com answers with 403, goeauto.pl is a parked domain. The actual website of GO+EAuto was not examined.
- **Qwello:** only 56 AC stations, qwello.eu shows no prices without JavaScript.
- **GreenWay ad hoc:** only in the PDF price list. The website does not state it.
- **ORLEN Charge ad hoc:** the page does not state separately which price applies, only that promotions do not.
- **Eleport ad hoc, Budimex ad hoc:** not stated.
- Blocking fees of Lidl, Kaufland, MOYA, TAURON, Eleport, ChargeEuropa and Polenergia: not stated on the pages used.
- Prices at individual cheaper stations (GreenWay, Budimex, Enefit, Eleport) and temporary promotions.

Not used as a source: elektromobilni.pl has a monthly comparison of 18 operators, but its terms forbid bots and publishing the data.
tylkoelektryki.pl reserves the rights to text and data mining.
