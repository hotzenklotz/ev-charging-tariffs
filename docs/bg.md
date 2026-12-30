# Bulgaria

Prices in EUR, checked on 2026-12-30. The euro replaced the lev on 2026-01-01. Only prices that a page states in euros are used, nothing is converted.

| Provider | Page | Method |
|---|---|---|
| Eldrive | <https://www.eldrive.eu/bg-bg/pricing>, idle fee also from the [terms](https://www.eldrive.eu/bg-bg/terms-conditions) | Provider's website, from HTML |
| Fines Charging | <https://finescharging.com/public-api>, VAT and idle fee from the [terms](https://finescharging.com/tos) | Provider's public API, one file with the price range of every location |
| Wink Charging | <https://www.winkcharging.com/bg/charging>, <https://www.winkcharging.com/bg/stations> | Provider's website, from HTML |
| Electrocharge (Electrohold, formerly CEZ) | <https://electrocharge.bg/bg/ceni/>, idle fee from the terms | Provider's website, from HTML |
| OMV eMotion | <https://www.omv.bg/bg/mobilnost-i-zarezhdane/elektricheski-zariadni-stantcii/omv-emotion-tarifi> | Provider's website, from HTML |
| Kaufland | [zanas.kaufland.bg](https://zanas.kaufland.bg/strategiya-za-ustoichivost/ustoichivost-v-kaufland/elektromobilnost-kaufland.html), checked against <https://www.goelectric.bg/zarezhdane/ceni> | Provider's website, from HTML |

## Remarks

- **Fines:** every location has its own price, so the data contains the range over the whole network, the notes the most common price. The API is
  offered to third parties without a key. It gives one price range per location, not per charger, so locations with AC and DC at different prices are left out.
  On 2026-12-30, 0.45 applied at about 87 % of the locations with only DC. The terms describe one price per station for guests and registered users alike.
- **Eldrive and Fines** charge the idle fee at some stations only, which the app shows. The free minutes start when charging ends.
- **Electrocharge** charges an idle fee from 10 minutes after the vehicle is full. The amount is only in the app.
- **OMV:** the fee starts after 120 minutes of charging. The [list of its stations](https://www.omv.bg/bg/mobilnost-i-zarezhdane/elektricheski-zariadni-stantcii)
  shows the same ad hoc prices per power class.
- **Wink:** the general price list says 0.41 for AC, but nearly all stations are listed at 0.44. Hence the range over all stations.
- **Kaufland:** the page is an announcement from August 2025 with the price in lev and, in brackets, in euros. The status becomes `needs_review` if
  GoElectric.bg states a different price or has not checked its table for 60 days. GoElectric.bg says that it checks Kaufland every week.
  Its table is under CC BY 4.0 according to its metadata, its robots.txt allows all pages, also for AI crawlers, and its terms only cover the sale of a book.
- **VAT:** Eldrive, Fines, Electrocharge and OMV state prices incl. VAT. Wink and Kaufland do not mention it. They are consumer prices and are taken as including VAT.

## Missing

- **Elfinity:** the price page only has prices in lev (day and night tariff), so it is outdated.
- **EVPoint, also at Lidl:** evpoint.bg rejects bots (403). According to GoElectric.bg, EVPoint runs the chargers at Lidl and only publishes a range from 2025.
- **EVN (EVN2GO):** evn.bg only refers to the app. Most of the stations there belong to EVPoint.
- **Electrip:** no prices on the website, only in the app.
- **Tesla:** the website rejects bots (403). GoElectric.bg lists prices of single locations only.
- **PPC blue:** one location in Sofia so far according to GoElectric.bg, ppcblue.bg only redirects in a loop.
- **Shell:** the page on charging has no content without JavaScript, no price page in the sitemap. According to GoElectric.bg, other operators run the chargers.
- **Lukoil:** website does not respond. According to GoElectric.bg, there is no network of its own, at least one station belongs to Fines.
- **Petrol:** its page lists chargers of Fines, Electrip and others, without prices.
- **EKO:** website rejects bots (403).
- **Sofia:** no municipal network with prices of its own came up in the web search. Not examined further.
- **GigaCharger, Megalan Charge, Kia Hypercharge:** prices only in the app according to GoElectric.bg. Not examined further.
- **Energo-Pro:** no page on charging in the sitemap.
- **Eleport:** its price page does not list Bulgaria.
- **IONITY, Fastned, Electra, Allego:** Bulgaria is not on their shared price pages.

Not used as a source: vsichkotok.bg, bgplug.com and capital.bg exclude Claude and other AI crawlers in their robots.txt.
