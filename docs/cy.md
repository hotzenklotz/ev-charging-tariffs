# Cyprus

Republic of Cyprus, prices in EUR incl. VAT. Only the network of the electricity authority publishes its prices, all others show them in
their app or per station.

## Sources

| Provider | Page | Method |
|---|---|---|
| EAC e-charge (Electricity Authority of Cyprus) | [e-charge service](https://www.eac.com.cy/en/non-regulated-activities/e-charge/) | HTML |

## Remarks

- The page has one price table for customers with and without an account, so both tariffs have the same prices.
- "Normal charging" is up to 22 kW, "fast charging" up to 120 kW DC. A second row in the price table makes the parser fail.
- The table says "November 2022 -", without a day. According to search results, an FAQ of EAC from September 2024 stated 0.41 €/kWh for normal
  charging, so the month is only in the notes and not used as `valid_from`.
- The page does not mention a blocking fee or rule one out.

## Missing

| Operator | Reason |
|---|---|
| pcharge (Petrolina) | [Website](https://www.pcharge.com.cy/en/home) has no prices. According to its terms, the hosts of the stations set them and the app shows them. It only states the amounts reserved for ad hoc payments |
| EV Power | [Terms](https://www.evpower.com.cy/terms-of-use) refer to the app for prices, some stations have additional fees |
| EKO Charge & Go | [Page](https://www.eko.com.cy/en/stations/products-2/eko-charge-go/) without prices, the instructions linked there are PDFs and were not read |
| Lidl | The [e-mobility terms](https://www.lidl.com.cy/c/en-CY/emobility-terms-conditions/s10030096) state no price. No other page about charging in the sitemap |
| Blink | No page for Cyprus in a search and no price found |
| Tesla | Website rejects bots (403) |
| Unicars at the Mall of Cyprus | Price of a single location only, known from search results. The page was not read |
| IONITY, Fastned, Electra, Allego | Not listed for Cyprus in this repo, not checked again |

Registers and third-party sources checked and not used:

- The national access point [traffic4cyprus.org.cy](https://traffic4cyprus.org.cy/dataset/electricvehiclecharges) has a dataset of the public
  chargers. The server did not answer (timeout), not even for robots.txt, so it is open whether the data contains prices.
- dom.com.cy excludes ClaudeBot in its robots.txt and was not read.
- Guides of rental, property and car sites only give rough price ranges or repeat the prices of EAC, according to search results.
