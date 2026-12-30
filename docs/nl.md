# Netherlands

## Sources

| Provider | Page | Method |
|---|---|---|
| Vattenfall InCharge | [Onze tarieven](https://incharge.vattenfall.nl/onze-tarieven), off-peak hours from [Slim Laden](https://incharge.vattenfall.nl/slim-laden) | HTML |
| TotalEnergies | [Vind een laadpaal & tarieven](https://totalenergies.nl/elektrisch-rijden/vind-laadpunt) | HTML |
| Shell Recharge | [Tarieven](https://www.shell.nl/elektrisch-opladen/Tarieven.html) | Data file behind the page |
| Qwello | [Tarieven](https://qwello.nl/tarieven) | HTML |
| Velian (formerly Equans) | [erevergelijken.eu](https://erevergelijken.eu/laadtarieven/), pages of five regions | Third party, HTML |
| Lidl | [Laadpalen](https://www.lidl.nl/c/laadpalen/s10015078) | HTML |
| Allego, Electra, Fastned, IONITY | see `src/operators` | HTML or data file |

- Public AC charge points mostly have a price fixed by a concession. Vattenfall, TotalEnergies and Velian therefore have one price
  rule per concession area, with the area as `location`, and a general `range` rule for stations whose area is unknown.
- Vattenfall announces prices "per 1 januari" without a year, the next such date is assumed. Areas without a new price keep the old one.
- Velian's own price file is off limits: `robots.txt` of go.velian.com excludes bots. The comparison site states for every price when it
  was read. After 45 days without a new reading, or when a price fixed for a year has expired, the status becomes `needs_review`.
  The contract SGZH1 is left out because its price changes monthly and it ends in 2026.
- Qwello charges a connection fee per hour from the start of the session, stored as a blocking fee with `after_minutes: 0`.
- The AC blocking fee of Allego in the Netherlands is not included, the shared parser only reads the DC fee.

## Missing

- **Tesla:** website rejects bots (403). ANWB and Carblogger only give rough ranges, undated or from January 2026.
- **Eneco:** only approximate prices ("+/- €0,42", "+/- €0,66"), the exact ones are shown per station.
- **Tango (Q8):** contradicts itself. One page says 85 cents at its own fast chargers, the price page says that prices differ per station.
- **bp pulse:** website rejects bots (403).
- **Shell Recharge:** ad hoc price is only shown on the payment terminal, no price for own AC charge points.
- **Shell ubitricity, Circle K, Powerdot, 50five, Q-Park, Orange Charging:** no prices on the pages checked, they refer to an app or
  the charge card provider or do not mention prices at all.
- **Laadnet, E-Flux by Road:** platforms, the owner of the charge point sets the price.
- **Leap24, MisterGreen:** TLS certificate of the website could not be verified. Press reports on Leap24 are from November 2025.
- **Albert Heijn, Jumbo, IKEA, Esso, TinQ, AVIA:** no page with current prices found. Some chargers at Albert Heijn are run by Eneco.
- **McDonald's:** included under Vattenfall, which runs the chargers.
- **Municipalities:** Amsterdam and Den Haag reject bots (403). The regional page for Gelderland and Overijssel lists concession prices
  of Allego (€0,422) and Qwello (€0,59 and €0,36) that differ from the standard prices in the data.
- **National open data (DOT-NL):** has prices per charge point, but is a price API of a third party.
