# Iceland

Prices in ISK incl. VAT. Checked on 2026-12-30.

## Sources

| Provider | Page | Method |
|---|---|---|
| ON (Orka náttúrunnar) | <https://www.on.is/verdskrar> | Provider's website, from HTML |
| Orkusalan | <https://www.orkusalan.is/verdskra> | Provider's website, from HTML, with the date of the price list |
| Orkan | <https://www.orkan.is/rafmagn/> | Provider's website, from HTML. Only a "from" price |
| InstaVolt | <https://instavolt.is/pricing-terms-and-conditions/> | Provider's website, from HTML |
| Atlantsolía | <https://www.atlantsolia.is/stodvar/> | Provider's website, from HTML: price list of the stations, and the blocking fee from the page of each station with chargers |
| HS Orka | <https://www.hsorka.is/hledslustoedvar/hlada-med-e1/> | Provider's website, from HTML. Only a "from" price |
| Ísorka, N1, Tesla | `src/providers/is/manual/`, `src/operators/manual/` | Manual (app-only prices or HTTP 403) |

- **VAT:** only ON states that its charging prices include VAT. The other pages do not mention VAT next to them. They are consumer
  prices, so they are taken as incl. VAT, and `notes` says that the page does not mention it.
- **ON:** AC costs less at neighbourhood stations (Hverfahleðsla) than at travel stations (Ferðahleðsla). The data has no field for
  the type of station, so AC is a range and `notes` holds both prices. The time fee for AC is stored as blocking fee without free minutes.
- **Orkusalan:** the data has no field for the connector, so the CHAdeMO price is only in `notes`. The price list covers CCS with
  150–225 kW, but the station list also has 40, 50, 240 and 300 kW. The e1 app charges its own prices there according to Orkusalan.
- **Orkan:** 49 kr./kWh applies at the cheapest stations. The blocking fee equals the price of one kWh, so it is higher elsewhere.
- **Atlantsolía:** five stations, all with the same price and blocking fee. The parser fails as soon as they differ. The pages do
  not say how to pay, so the tariff is stored as registered: the e1 website lists Atlantsolía as a partner of its app.

## Missing

- **Ísorka:** one of the largest networks, but the pages checked (network, app, help, questions) state no prices, only the app does.
- **N1:** website answers with 403.
- **Tesla:** website answers with 403, prices differ per location and time.
- **Olís, ÓB:** the charging and fuel price pages state no charging prices.
- **Orkubú Vestfjarða:** robots.txt excludes the whole website.
- **Bílorka (Brimborg):** bilorka.is only shows the default page of the web server, brimborg.is states no prices of the network.
- **e1:** platform for the stations of many owners who set their own prices.
- **Orkan, other stations and Orkulykill discount:** the price table the page refers to contains no charging prices. The discount of
  12 kr./kWh does not apply to the only published price.
- **Ísorka discount of up to 20 %** for customers with home charging: no price it refers to.
- **Blocking fees** of Orkusalan and InstaVolt: not stated on the pages used.
- **IONITY, Fastned, Electra, Allego:** Iceland is not on their shared price pages.

Third-party sources not used: hledslukort.is compares all networks, but its terms require written consent for automated reading.
The [Eleport price report](https://eleport.com/price-report/) appears only about every six months, see `docs/lu.md`.
