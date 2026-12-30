# Slovakia

Prices in EUR incl. VAT, checked on 2026-12-30.

| Provider | Page | Method |
|---|---|---|
| ZSE Drive | <https://motor.sk/nabijacie-stanice/> | Third party, from HTML. The date of the price list must match the current one on <https://zsedrive.sk/> |
| GreenWay | <https://greenwaynetwork.com/sk/cennik/> | Provider's website, from HTML. During promotions the crossed out regular price |
| ejoin GO | <https://ejoin.eu/cennik> | Provider's website, from HTML |
| OMV eMotion | <https://www.omv.sk/sk/mobilita/omv-emotion/cennik-omv-emotion> | Provider's website, from HTML |
| Shell Recharge | <https://www.shell.sk/nabijanie/cennik.html> | Provider's website, from the data file behind the page |
| MOL Plugee (Slovnaft) | <https://molplugee.sk/sk/cena> | Provider's website, from HTML |
| IONITY | see `src/operators` | Provider's website, from HTML |

## Notes

- **ZSE Drive** publishes its prices only as PDF. When a new price list applies and motor.sk still has the old one, the status is
  `needs_review` and the last prices stay. This is expected from 2027-01-01, when the next price list starts. Its prices per kWh and
  free minutes at own stations are the same as in the one of 2026-12-01 (both PDFs compared by eye).
  - motor.sk says "Ultra above 100 kW", the PDF says from 100 kW, which is what the data uses.
  - AC stations in residential areas have 720 instead of 180 free minutes, according to the PDF.
  - ZSE Drive also operates the chargers at Kaufland, according to motor.sk.
- **GreenWay:** the page says that the blocking fee "applies from 20:00 to 08:00". According to the price list (PDF), these are the hours
  in which it does not apply to AC. The data follows the PDF. The PDF also gives DC up to 25 kW 180 free minutes instead of 90.
- **ejoin:** the page about the network shows "1.00 €/min" next to the price per kWh without an explanation. The price list does not
  mention it, so the blocking fee is `unknown`.
- **OMV:** the page distinguishes "DC" (up to 50 kW), "Destination" and "On the go". The last two have no stated power limits, so they form
  a price range above 50 kW. The temporary price for users of the new app until 2027-01-06 is not included.
- **MOL:** the fee after 30 minutes is a usage fee that also applies while charging. The page does not state whether VAT is included.
  These are consumer prices and taken as including VAT.

## Missing

- **ZSE Drive START, PARTNER SAFE, ROAD SAFE, FLAT SAFE, PRO SAFE and the price of DriveX stations:** only in the PDF. mojelektromobil.sk
  has the complete table, but forbids copying and distributing its articles without consent. Other pages found are outdated or incomplete.
- **Lidl:** the prices are on a customer service page that is empty without JavaScript. Third parties contradict each other.
- **Tesla:** website answers with 403, prices differ per location and time.
- **Kaufland:** kaufland.sk blocks automated requests. The chargers belong to ZSE Drive.
- **GreenWay ad hoc:** only in the PDF. The page states ad hoc prices for Croatia and Czechia, but not for Slovakia. motor.sk has those of an older price list.
- **ejoin ad hoc:** only shown at the station.
- **SSE:** sse.sk did not answer (timeout), so no price was checked.
- **VSE:** belongs to the ZSE group, no price list for charging found on its website.
- **ORLEN:** no page about charging in the sitemap of orlen.sk.
- **AgeVolt:** platform for the stations of many owners. No price page in its sitemap.
- **Powerdot:** robots.txt excludes the tariff pages, no Slovak price found.
- **Allego, Electra, Fastned:** Slovakia is not on their shared pages.
- **MOL at the till:** packages of 20 or 40 kWh.

Not used as a source: ev.sk (prices from 2026-11-05, older than the price list of ZSE Drive) and fuelky.info (from 2026-09-01).
