# Denmark

Prices in DKK incl. VAT. Checked on 2026-12-30.

## Sources

| Provider | Page | Method |
|---|---|---|
| Allego, Fastned, IONITY | Shared pages, see `src/operators` | Provider's website |
| Circle K | https://www.circlek.dk/opladning/pris | Provider's website, price of the day |
| Eviny | https://www.eviny.dk/ | Provider's website |
| Norlys | https://norlys.dk/opladning/paa-farten/ and https://norlys.dk/opladning/oplad-ude/ | Provider's website ("from" prices, plans as a discount on them), ad hoc list price from FDM |
| OK | https://www.ok.dk/privat/produkter/opladning/ude/ladestander-priser | Provider's website |
| Q8 | https://www.q8.dk/priser/ | Provider's website for 22 kW, rapid charging from FDM |
| Recharge | https://rechargeinfra.com/dk/priser/ | Provider's website. The English page shows other, higher prices for Denmark; the Danish one matches FDM |
| Uno-X | https://unoxmobility.dk/privat/produkter/opladning | Provider's website |
| Clever, E.ON Drive, NRGi, Shell Recharge, Tesla | https://fdm.dk/guides/elbil/se-prisen-lade-din-elbil-paa-en-offentlig-ladestander | Third party: price overview of the automobile club FDM |

FDM updates its overview about once a week. The tables are Infogram embeds, the parser reads the data in the embedded page.
After 45 days without an update the status becomes `needs_review`. FDM lists rapid charging without a subscription only,
as list prices: single stations can differ and apps are often cheaper.

- **Clever:** prices vary during the day, so the tariff is a range.
- **Tesla:** range over all Danish stations in FDM's table. Differences by time of day are not in it.
- **Norlys:** the website says from 3.49 kr./kWh for DC, FDM lists 4.69 without a subscription. Both are included as separate tariffs.
  For Oplad Ude Plus the product card says 20 % discount, the comparison table on the same page 10 %. The card is used, it agrees with the page description ("op til 20 %").

## Missing

- **Clever One, Norlys Oplad Ude 15 and 25:** flat rate or a kWh package plus a variable energy surcharge, no price per kWh.
- **Clever, E.ON Drive, NRGi, Shell AC prices and app prices:** Clever only shows them per station; E.ON and Shell (DCC) reject automated requests
  or state none; none found for NRGi.
- **Tesla membership:** the monthly fee only appears in FDM's changing weekly comment, the Tesla website rejects automated requests.
- **Norlys customers with a home charger:** 20 % discount, requires a charging subscription at home.
- **Circle K Extra:** "best price" for members without an amount.
- **Shell Card discount of 1 kr./kWh:** temporary promotion.
- **EWII:** hourly dynamic prices, a fixed one only at Copenhagen Airport.
- **PowerGo:** prices only per station. **EDF:** dynamic prices according to FDM.
- **Spirii, Monta:** platforms, the station owners set the prices.
- **EV-EL, Mercedes-Benz, Stella:** only a few stations. EV-EL has readable prices with time windows, see https://ev-el.dk/priser.
- **Lidl:** no charging prices on the website. **Vattenfall InCharge, Drivee, Sperto:** no readable Danish price page found.
- **Blocking fees:** not stated on any of the pages used, so always `unknown`.
