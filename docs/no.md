# Norway

Prices in NOK incl. VAT. Checked on 2026-12-30.

## Sources

| Provider | Page | Method |
|---|---|---|
| Allego, IONITY | Shared pages, see `src/operators` | Provider's website |
| Circle K | https://www.circlek.no/lading/ladepriser | Provider's website |
| Eviny | https://hurtiglading.eviny.no/ | Provider's website |
| Ishavsveien | https://www.ishavsveien.no/priser/ | Provider's website |
| Kople | https://www.kople.no/veiledning/ladepris-detaljert-info/ | Provider's website |
| Mer | https://no.mer.eco/ladenettverk/priser/ | Provider's website |
| Ragde Charge | https://ragde.no/charge/ | Provider's website, "from" prices per region |
| Recharge | https://rechargeinfra.com/no/priser/ and https://rechargeinfra.com/no/abonnement/ | Provider's website, the parser fails if the two pages disagree |
| St1 | https://st1.no/privat/produkter/lading | Provider's website |
| Trondheim kommune | https://www.trondheim.kommune.no/parkering/innhold/parkere/elbil/ | Municipality's website |

- **VAT:** only Mer and Circle K (in its FAQ) state that prices include VAT. The others publish consumer prices without mentioning it, they are taken as they are.
- **Kople:** Northern Norway (price area NO4) is a `location`, the general rules apply elsewhere. Only Kople's own stations, it also runs many for others.
- **Ishavsveien:** the page only states the price for 22 kW that applies from 2027-01-01. Nothing is stated for chargers between 120 and 150 kW.
- **Eviny and Mer** have agreed to merge, so one of the pages may disappear.
- **Blocking fees:** not stated on any of the pages used except those of Allego and IONITY, so `unknown`.

## Missing

- **Tesla:** the website rejects automated requests. Prices differ by station and time of day.
- **Uno-X:** the website only says that the price is shown at the charger or in partner apps. The former E.ON stations are part of Uno-X.
- **St1 by card, Circle K normal charging:** St1 only states the app price, Circle K only the price at a few hotels (Scandic and Favn Hafjell).
- **Lad Opp (Helgeland Kraft):** https://ladopp.no/betaling/ states 5.99 for rapid charging without a date, while a comparison site lists clearly higher prices. Probably outdated.
- **Oslo:** hourly spot price plus fixed surcharges, no fixed price per kWh. **Bergen:** the price follows the average power price of the previous month in steps, the page does not state the current step.
- **APCOA:** prices only per location. **Lyse, Ishavskraft, YX:** no page about public charging found in a brief look at their websites or sitemaps. Ishavskraft is a partner in Ishavsveien.
- **Coop, Rema 1000, Kiwi:** no networks of their own found. Mer names Coop, Uno-X names Rema 1000 and Kople names a Kiwi shop as locations of their chargers. The website of Kiwi was not checked.
- **Møller, Elton and Ladeklubben of the EV association:** charge cards and apps for the stations of others, so roaming.
- **Mer Bedrift:** 10 % off for 49 kr per month, for businesses only.

Third-party overviews that cannot be used:

- **NAF** (automobile club): up to date and readable, but the terms of use forbid republishing content and building a database from it without written consent.
- **elbil.no** (EV association): rejects automated requests.
- **ladr.no:** the terms of use forbid automated extraction on a large scale and building a competing database.
- **elbil24.no:** robots.txt excludes AI crawlers and use as AI input, so it was not read.
