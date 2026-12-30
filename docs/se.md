# Sweden

Prices in SEK incl. VAT. Checked on 2026-12-30.

## Sources

| Provider | Page | Method |
|---|---|---|
| Allego, IONITY | Shared pages, see `src/operators` | Provider's website |
| Circle K | https://www.circlek.se/laddning/priser | Provider's website, only the table of its own chargers |
| E.ON Drive | https://laddpriser.nu/laddkort | Third party: comparison of charging plans, checked against E.ON's price list according to the page |
| Eviny | https://www.eviny.se/ | Provider's website |
| Lidl | https://www.lidl.se/c/ladda-hos-lidl/s10018428 | Provider's website |
| Mer | https://se.mer.eco/laddstationer/priser/ | Provider's website, "from" prices by time of day |
| OKQ8 | https://www.okq8.se/elbilsladdning/kostnad-ladda-elbil/ | Provider's website |
| Parkering Göteborg | https://www.parkeringgoteborg.se/elladdning/ladda-pa-besoksparkering/ | Provider's website |
| Recharge | https://rechargeinfra.com/se/priser/ | Provider's website |
| St1 | https://st1.se/privat/produkter/ladda-bilen/priser | Provider's website, range over all stations listed |
| Uppsala Parkering | https://uppsalaparkering.se/elladdning/parkera-och-ladda/ | Provider's website |
| Vattenfall InCharge | https://incharge.vattenfall.se/ladda-pa-vagen/laddpriser | Provider's website, usual range at its own stations |
| Powerdot, Tesla | `src/operators/manual/` | Manual (`robots.txt` / HTTP 403) |

- **VAT:** none of the operators' pages mentions it. Consumer prices in Sweden have to include it, so they are taken as they are.
  The parsers fail if a page starts to mention prices without VAT.
- **E.ON Drive:** the website answers automated requests with 403. laddpriser.nu allows them in its robots.txt and links no terms of use.
  45 days after its last update the status becomes `needs_review`.
  The introductory offers end on 2026-12-31. The base fees and the Member discount from 2027 are published, also in
  [E.ON's press release](https://via.tt.se/pressmeddelande/4580086/eon-lanserar-ny-laddapp-nya-erbjudanden-for-olika-korbehov).
  The Member prices from 2027 are calculated from the Direct prices, the kWh prices of Plus and Premium are assumed to stay the same.
  According to the press release the 10 % for Member are meant for existing E.ON Drive customers.
- **Mer:** the page only has a price table for fast charging. The fixed price for payment without an account is mentioned without an amount.
- **OKQ8:** an answer further down the page says that registered customers pay less, but the table lists the same prices for everyone.
- **Recharge:** the subscription page calls the app prices "from" prices, the price page used here does not.
- **Vattenfall InCharge:** the range is approximate. Prices depend on the station and the time of day.

## Missing

- **Tesla:** the website answers automated requests with 403. laddpriser.nu only has estimated averages, and a membership fee last confirmed in 2024.
- **ICA, Biltema:** the websites answer automated requests with 403.
- **Preem:** the page about charging and the page with fuel prices state no charging price.
- **Powerdot:** robots.txt disallows the pages with tariffs.
- **Uno-X:** no Swedish website found under the names tried.
- **Qwello:** the website is a script application without readable prices for Sweden.
- **Bee:** bee.se does not respond and beecharging.com is only a placeholder.
- **Jureskogs, ChargeNode:** no public charging price on the start page.
- **Nimbnet:** the domain now leads to an unrelated website. **Nima Energy:** part of Vattenfall InCharge since July 2026 according to laddpriser.nu.
- **Eways, Stockholm Exergi, Göteborg Energi:** no public charging price found from the start page or sitemap.
- **Greenely, Laddkoll:** not checked further, no charging network of their own known.
- **Skellefteå Kraft:** runs its rapid chargers together with OKQ8, no price list of its own found.
- **Öresundskraft, Mälarenergi, Parkering Malmö, Stockholm Parkering:** pages about public charging without a price per kWh.
- **Fastned, Electra:** Sweden is not on their shared pages.
- **Monta, Virta:** not checked, they are platforms where the station owners set the prices.
- **Circle K EXTRA:** "best price" for members without an amount.
- **Business tariffs** such as the OKQ8 company card and Mer Energy for companies.
- **Vi Bilägare:** its price comparison is only for subscribers, so it is not used.
- **Blocking fees:** not stated on the pages used, except for Allego and IONITY, so `unknown`.
