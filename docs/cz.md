# Czechia

Checked on 2026-12-30. All prices are read from the operators' own websites (`source.method: "scraped"`).

| Provider | Page | Read from |
|---|---|---|
| ČEZ futurego | https://futurego.cz/cs/verejne-dobijeni/cenik | HTML |
| PRE POINT | https://www.pre.cz/cs/domacnosti/emobilita/verejne-dobijeni/, one page per tariff | HTML |
| E.ON Drive | https://www.eon-drive.cz/pro-ridice | HTML |
| Teplárny Brno | https://www.emobilitabrno.cz/cs/cenik-dobijeni | HTML |
| Lidl | https://www.lidl.cz/c/e-mobilita/s10012567 | HTML |
| MOL Plugee | https://molplugee.cz/cz/ceny | HTML |
| innogy | https://emobilita.innogy.cz/ | HTML |
| Shell Recharge | https://www.shell.cz/dobijeni/cenik.html | Data file behind the page |
| ORLEN Charge | https://www.orlen.cz/paliva/orlen-charge | HTML |
| OMV eMotion | https://www.omv.cz/cs/mobilita/e-mobilita/tarify-omv-emotion | HTML |
| Electra, IONITY | Shared page for all countries, see `src/operators` | |

## Notes

- **ČEZ:** new prices from 2027-01-01 are announced only in a PDF. If the table on the page still belongs to the old price list
  after that date, the status becomes `needs_review`.
- **MOL:** the label shown on small screens calls the ULTRA price for registered customers "without registration". The row label
  and the higher price in the actual row without registration show that this is a mistake on the page.
- **Shell:** the page lists every location with its price. The data contains the resulting range.
- **OMV:** the page only states an HPC price. Its text gives the ad hoc price as that of 2027, the table has no date.
- **Teplárny Brno:** DC prices for registered customers depend on the station. The introductory price of the Červený mlýn hub is not included.
- **MOL, ORLEN, Lidl and E.ON** do not state on the page read whether VAT is included. For E.ON, its price list (PDF) confirms it.
  The others are consumer prices and are taken as including VAT.

## Missing

- **Tesla:** the website rejects automated requests (403), prices differ per location.
- **GreenWay:** greenway.cz answers with a browser check that redirects to an unrelated domain. No Czech price list found.
- **Kaufland:** the page on charging states no price. According to the press, ČEZ operates the stations.
- **EVmapa:** a platform for many operators, its start page states no national price. The price list of single operators was not checked.
- **Powerdot:** no Czech price found in a web search.
- **Lidl without the app:** the price is only shown when charging.
- **innogy for registered customers, exact prices per power class:** only in a PDF.
- **ČEZ, PRE, E.ON and Teplárny Brno at stations of others:** roaming, out of scope.
- **MOL at the till:** packages of 20 or 40 kWh instead of a price per kWh.
