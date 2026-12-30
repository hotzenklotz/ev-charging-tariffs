# Hungary

Prices in HUF, checked on 2026-12-30.

| Provider | Page | Method |
|---|---|---|
| MVM Mobiliti | <https://evclub.hu/villanyauto-toltes-ara-toltohalozatok/>, checked against <https://mobiliti.hu/emobilitas/nyilvanos-toltes/mennyiert-tolthetek-regisztralt-ugyfelkent/dijak> and the page of the VIP plan | Third party (EV Club Magyarország), from HTML. Fee and discount of the VIP plan from Mobiliti |
| MOL Plugee | <https://molplugee.hu/hu/araink> | Provider's website, from HTML |
| E.ON Drive (EDRI) | <https://www.edri.com/hu-hu/terms-of-use>, <https://www.edri.com/hu-hu/tariffs> | Provider's website, from HTML. The annex of the terms takes precedence, both pages have to agree |
| Lidl | <https://www.lidl.hu/c/e-tolto/s10018220> | Provider's website, from HTML |
| OMV eMotion | <https://www.omv.hu/hu/utazas/omv-emotion/dijcsomagok>, <https://www.omv.hu/hu/utazas/omv-emotion> | Provider's website, from HTML. Both pages have to agree |
| Shell Recharge | <https://www.shell.hu/elektromos-auto-toltes/arazas.html> | Provider's website, data file behind the page |
| E.ON drivE.ON | <https://www.eon.hu/hu/e-mobilitas/driveon.html> | Provider's website, from attributes in the HTML |
| IONITY | see `src/operators` | Provider's website, from HTML |

## Notes

- **Mobiliti:** its own page shows the price table only as an image. The status becomes `needs_review` if the overview is older than
  60 days, if the file name of the image has a later month than the overview, or if the VIP price that Mobiliti states in its text
  (243 HUF at ultra fast chargers) does not match. Prices differ per charger, so the data contains the range, the notes the price at most chargers.
  The lower end of the VIP range is calculated and may not exist, because specially priced chargers get no discount.
  evclub.hu allows all robots except for its admin pages. Its terms allow short quotes with a link and do not mention automated reading.
- **E.ON:** two networks. E.ON Drive Infrastructure (id `eon`) runs the larger one, E.ON MyEnergy the chargers of the drivE.ON app (id `eon-myenergy`).
  Prices of other networks in the app are not included. The page of drivE.ON does not define "UFC", 150 kW is an assumption.
  A promotion of E.ON Drive at ten locations until 2027-01-03 is not included.
- **MOL:** the fee of 0.5 HUF per minute is low, but this is what the page states. According to tolts.hu it is waived for AC as long as
  the reduced AC prices apply. MOL's page does not say so.
- **Lidl:** Mobiliti is taking over the chargers in stages. Its own footnote limits the reduced prices to 2026-10-31, while the page of Lidl
  still states them without an end date. The data follows Lidl.
- **VAT:** Mobiliti, OMV, Shell and drivE.ON state gross prices. MOL, Lidl and E.ON Drive do not say so next to the prices.
  They are consumer prices and are taken as including VAT.

## Missing

- **Tesla:** the website rejects automated requests (403), prices differ per location and time.
- **Mobiliti ad hoc:** prices are only shown when starting a session. Without registration there is a handling fee of 500 HUF on the web.
- **ALDI, Penny:** E.ON Drive runs chargers at ALDI. Penny names the Polyfazer app and no price.
- **Auchan, SPAR, McDonald's and others:** Mobiliti runs chargers there.
- **TEA (teapont.hu):** prices per location, shown on a map only. The website states just a 10 % discount for prepaid credit and a start fee of 69 HUF.
- **ALTE-GO:** the page states 260 HUF/kWh in an incomplete sentence without a date, next to a business price from 2022. Not reliable enough.
- **CURB, Parkl, EP Charger, Stormi:** prices differ per location according to tolts.hu. CURB announces them per station in its news.
  No prices in the HTML of the start pages of Parkl and Stormi and of the price page of EP Charger.
- **ORLEN:** no page on charging in the sitemap of orlen.hu.
- **Teslagoo:** teslagoo.hu and teslagoo.com do not respond, no prices found in the web searches.
- **Budapest:** no separate municipal network with prices of its own came up in the web searches. Not examined further.
- **Allego, Fastned, Electra:** their shared pages do not list Hungary.
- **MOL in the shop:** packages of 20 or 40 kWh instead of a price per kWh.
- Blocking fees of Mobiliti, Lidl and Shell: not stated on the pages used.

Not used as a source: otpr.hu, the national register with prices, blocks AI crawlers in its robots.txt and reserves rights to automated use.
The price images of Mobiliti are in a folder that its robots.txt excludes.
