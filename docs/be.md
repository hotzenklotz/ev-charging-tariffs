# Belgium: sources

Allego, Electra, Fastned and IONITY come from `src/operators`. All other values are read from the HTML or data file of the provider's own website.
All pages state prices incl. VAT, except Interparking, which does not mention VAT.

| Provider | Page | Method |
|---|---|---|
| EnergyVision | [Charge card](https://www.energyvision.be/nl-be/elektrisch-rijden/de-goedkoopste-snellaadprijs-van-het-land) | HTML |
| Antwerpen laadt (TotalEnergies) | [Tarieven](https://www.antwerpenlaadt.be/tarieven) | HTML |
| Interparking | [Charging](https://www.interparking.be/nl/charging/) | HTML |
| DATS 24 (Colruyt Group) | [Laadpas](https://dats24.be/nl/particulier/laden/laadpas) | HTML |
| Q8 electric | [Pricing](https://www.q8.be/en/electric-charging/q8-electric-pricing) | HTML |
| Lidl | [E-mobility](https://www.lidl.be/c/nl-BE/e-mobility/s10018194) | HTML |
| Sparki | [Laadpas](https://sparki.be/elektrisch-rijden/laadpas/) | HTML |
| Shell Recharge | [Tarieven](https://www.shell.be/nl_be/elektrisch-opladen/tarieven-shell-recharge.html) | Data file behind the page (`.model.json`) |
| ALDI | [Supermarkten](https://www.aldi.be/supermarkten.html) | HTML |

## Remarks

- **Antwerpen laadt** is the network of TotalEnergies in the city of Antwerp only. The AC price depends on the concession, so it is a range.
  The blocking fee counts from the end of charging. The schema only knows minutes since the start of the session, so the fee is in `notes`.
- **EnergyVision:** the page only states the price of fast chargers with card or app, not AC or ad hoc prices.
- **Interparking:** the connection fee without Pcard+ is stored as a blocking fee from the first minute.
- **Q8:** the page rules out any costs besides the kWh price, hence `blocking_fee: none`.
- **Sparki** reserves surcharges, so its prices are "from" prices. The bank card price is not on the page.
- **Shell:** AC prices of the community network are set by the hosts and only shown in the app.

## Missing

- **TotalEnergies outside Antwerp:** the price map rejects bots (403). The FAQ only says "between € 0,39/min and € 0,69/kWh", which is not a usable range.
- **Tesla:** website rejects bots (403), prices differ per location.
- **Powerdot:** robots.txt excludes the tariff pages.
- **ENGIE Vianeo:** no price for Belgium on the pages checked, third parties report different prices per location.
- **Circle K:** its charging pages show no price.
- **Carrefour:** website rejects bots (403).
- **Delhaize:** no price page found, only prices of single locations at third parties.
- **Blink (formerly Blue Corner), MobilityPlus, Stroohm, Powerland:** no driver prices of their own on the pages checked. At Stroohm the host sets the price.
- **Luminus:** only the surcharge of its charge card (€ 0,03/kWh) is public, not the price at its own stations.
- **D'Ieteren Energy (EDI), Eneco eMobility:** no prices at own stations on the pages checked.
- **Public Charging Belgium, Vattenfall InCharge:** no reachable Belgian website found.
- **City of Ghent:** publishes the blocking fee of its TotalEnergies charge points, but refers to the operators for the price.
- **Interparking night subscription:** limited to certain car parks and hours, price not evaluated.
