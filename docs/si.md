# Slovenia

Prices in EUR incl. VAT, checked on 2026-12-30.

| Provider | Page | Method |
|---|---|---|
| Petrol | <https://www.petrol.si/mobilnost/zasebni-uporabniki/javne-elektricne-polnilnice/cenik-polnjenje>, plans from <https://www.petrol.si/mobilnost/zasebni-uporabniki/paketi-polnjenja> | Provider's website, from HTML |
| Gremo na elektriko (Elektro Ljubljana) | <https://www.gremonaelektriko.si/vozniki> | Provider's website, from HTML |
| MOONcharge (Porsche Slovenija) | <https://www.moon-energija.si/podjetja/produkti/moon-charge> | Reviewed PDF price list; daily check verifies the linked PDF URL has not changed |
| MegaTel (Mega Mobility) | <https://www.megatel.si/ceniki> | Reviewed PDF price list; daily check verifies the linked PDF URL has not changed |
| Enertec E-charge | <https://enertec.si/e-mobilnost/mreza-polnilnih-postaj-enertec-e-charge/> | Provider's website, from HTML |
| MOL Plugee | <https://molplugee.si/si/cene> | Provider's website, from HTML |
| GEN-I | <https://www.gen-i.si/dom/trajnostne-resitve/e-mobilnost/cenik/redni-cenik-e-polnjenja/> | Provider's website, from HTML |
| IONITY | see `src/operators` | Provider's website, from HTML |

## Notes

- **Petrol:** only the table for Slovenia is used, not the ones for Croatia and for the stations of other operators.
  - The prices of the OneCharge plans are calculated. According to the terms of the plans (PDF), the discount applies to the energy only,
    not to the fee per minute. The page does not say how Petrol rounds, so they are not rounded to cents.
  - Some locations, such as Ljubljana airport and several municipalities, have other prices or a start fee. They are only in a PDF.
- **Gremo na elektriko:** prices differ between three zones, which are given as `location` (`cona-1` to `cona-3`). Which station belongs to
  which zone is only in PDFs. The price list until 2026-11-30, which the page still shows, is ignored. In Ljubljana, parking may cost extra while charging.
- **Enertec** runs the fast chargers at Hofer stores. Their price above 50 kW is called a promotion, but it is part of the price list and
  valid "until further notice", so it is included with `location` `hofer`. The page does not mention a blocking fee.
- **MOL:** the fee after 30 minutes is a usage fee that also applies while charging. The page does not state whether VAT is included.
  These are consumer prices and taken as including VAT.
- **MOONcharge, MegaTel:** both publish their price lists only as versioned/dated PDFs. As long as the linked PDF URL on the website matches `src/providers/si/manual/mooncharge.json` / `megatel.json`, those reviewed values apply; if a new PDF is linked, the status becomes `needs_review`.
- **GEN-I:** the page states the prices with and without VAT. The fee of 0.05 € per minute is a parking fee after five hours.

## Missing

- **Lidl:** the prices are on a customer service page (informacije.lidl.si) that is empty without JavaScript. The terms of use on lidl.si name no price.
- **Petrol BREZSKRBNI M, L, XL:** 36, 71 and 125 € per month incl. 1,425, 2,850 and 5,000 kWh per year. The schema cannot express included energy,
  and the page states no price beyond it.
- **MOL and Petrol at the till:** packages of 20 to 40 kWh.
- **Tesla:** the website answers with 403, even for robots.txt.
- **eFrend:** app for the stations of many operators, its price list is a separate document that is not in the HTML of <https://efrend.si/efrend-charge>.
- **SPAR:** the page on charging stations answers with 403.
- **OMV:** omv.si does not respond. According to press reports, Shell took over fuel stations of OMV and MOL.
- **Shell:** no page on charging in the sitemap of shell.si. According to press reports, it has no chargers in Slovenia yet.
- **Hofer:** see Enertec.
- **Avant2Go:** car sharing. No prices for charging other cars found in its sitemap and its FAQ on costs.
- **Energetika Ljubljana, Mercator:** no page on charging prices found in their sitemaps.
- **Elektro Maribor, Elektro Gorenjska, Elektro Primorska:** no price list for charging found in their sitemaps. **Elektro Celje:** its sitemap did not load.
- **Implera:** implera.si does not respond.
- **Municipal networks:** no separate price list found in the web searches. Some municipalities are exceptions in Petrol's price list.
- **Allego, Electra, Fastned:** Slovenia is not on their shared pages.

Not used as a source: elektricni-avtomobili.si has a current comparison, but its terms forbid collecting data automatically
("niti zbirati podatkov samodejno (s strganjem, roboti …)"). naelektriko.si was last checked by its editors on 2026-11-19 and says that it is not updated automatically.
