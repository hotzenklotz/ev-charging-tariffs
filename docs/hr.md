# Croatia

Prices in EUR incl. VAT, checked on 2026-12-30.

| Provider | Page | Method |
|---|---|---|
| HEP ELEN | <https://elen.hep.hr/> | Provider's website, from the two CSV price lists linked there |
| Petrol | <https://www.petrol.hr/mobilnost/privatni-korisnici/javne-elektricne-punionice/cjenik-punjenja> | Provider's website, from HTML |
| Hrvatski Telekom (espots) | <https://poslovni.ht.hr/e-mobilnost> | Provider's website, from the newest CSV price list linked there |
| Electrip | <https://electripglobal.com/hr/za-vozace> | Provider's website, from HTML |
| Eleport | <https://eleport.com/hr/punjenje/> | Provider's website, from HTML and the CSV price list linked there. Both have to agree |
| GreenWay | <https://greenwaynetwork.com/hr/cjenik/> | Provider's website, from HTML. During promotions the crossed out regular price |
| MOL Plugee (Tifon) | <https://molplugee.hr/hr/cijene> | Provider's website, from HTML |
| Lidl | <https://www.lidl.hr/c/e-punionice/s10038053> | Provider's website, from HTML |
| IONITY | see `src/operators` | Provider's website, from HTML |

## Notes

- **CSV price lists:** several Croatian operators publish their prices as a CSV file with fixed columns, which is worth looking for
  when adding another one. The file names contain a date, so the parsers take the address from the page.
- **HEP ELEN** has different prices on and off the motorway. The data has no field for that, so it contains the range. The blocking fee
  cannot be a range: the data contains the one at motorways (0.14 €/min), elsewhere it is 0.06 €/min, see `notes`.
  No price above 50 kW off the motorway is published. "Direktno plaćanje" is payment without registration, according to the terms of use.
- **Petrol:** the additional fee per minute also applies while charging. A PDF lists about ten locations with other prices, which are not
  included. The stations of Crodux belong to Petrol.
- **Hrvatski Telekom** states one price per station (141 on 2026-12-30). The data contains the lowest and highest one. Its price list
  also has roaming prices, which are not included.
- **Electrip:** the page has a price for "DC" and one for "HPC" without a limit. Its DC chargers have 60 kW, the next larger ones 400 kW.
  The price list of Hrvatski Telekom also separates Electrip's prices at 60 kW.
- **Eleport:** the page only states an idle fee for locations in Riga, so the blocking fee is `unknown`.
- **GreenWay:** the page says that the fee per minute applies from 07:00 to 21:00. According to the price list (PDF, from 2026-10-15), it does
  not apply to AC from 20:00 to 08:00, and there are no free hours for DC. The data has the hours of the page, but for AC only.
- **MOL:** the fee after 30 minutes is a usage fee that also applies while charging. The page does not state whether VAT is included.
  These are consumer prices and taken as including VAT.
- **Lidl:** the terms of use say that prices may differ per location, the page states one price for all.

## Missing

- **Qelo:** the price list is an image.
- **Tesla:** website answers with 403, even for robots.txt. Prices differ per location and time.
- **Kaufland:** the page about the chargers states no price, the contract is with ChargePoint (has.to.be).
- **INA:** no page about charging in its sitemap, no charging prices on the page with its price lists.
- **MOON (Porsche Croatia):** prices are only shown in the app.
- **E.ON:** website answers with 403.
- **ENNA Charge:** states readable prices on <https://enna-charge.com/> (0.62 €/kWh DC, 0.49 €/kWh AC), but has only three locations so far. Worth adding when it grows.
- **ACCIONA:** no Croatian page in its sitemap.
- **Tommy:** its chargers are operated by Hrvatski Telekom.
- **SPAR, Plodine:** no page about charging found. The sitemap of plodine.hr does not exist.
- **Municipal networks:** no separate price lists found. Some cities, such as Gospić, Bjelovar and Belišće, are in the network of Hrvatski Telekom.
- **Allego, Electra, Fastned:** Croatia is not on their shared pages.
- **Packages at the till** of Petrol and MOL.

Not used as a source: puni.hr and adriaticcharge.com, because their robots.txt excludes AI crawlers.
