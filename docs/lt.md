# Lithuania

Prices in EUR incl. 21 % VAT, checked on 2026-12-30.

## Sources

| Provider | Page | Method |
|---|---|---|
| Ignitis ON | <https://ignitison.lt/kainos>, <https://ignitison.lt/prenumerata> | Provider's website, ranges per power class. Lankstus is calculated from the stated discount |
| Eldrive | <https://eldrive.eu/lt-lt/pricing> | Provider's website |
| Elektrum Drive | <https://www.elektrum.lt/lt/elektrum-drive/kainos> | Provider's website |
| Lidl | <https://www.lidl.lt/c/e-mobilumas/s10024740> | Provider's website |
| Eleport | <https://eleport.com/lt/ikrovimas/> | Provider's website, tab for Lithuania |
| Enefit, Inbalance grid, Vilniaus apšvietimas (Vilnius), Kaunas, Via Lietuva (state roads), Neste | <https://ev.vialietuva.lt/> | Third party: open data of the national register |
| IONITY | see `src/operators` | Provider's website |

### Register of Via Lietuva

Operators have to report stations and prices to the register, which publishes them as [open data](https://ev.vialietuva.lt/atviri-duomenys-1)
(OCPI) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): free to use and share, naming the source, the license and changes,
which every tariff does in `notes`. The site has no robots.txt (404). Two files are read per day, for all six networks together.

- **Used** only for networks without readable prices on their own website. A price is ignored if less than 2 % of the connectors have it.
  The parser fails if a network has not reported anything for 14 days, has far fewer stations, or suddenly has several prices.
- **VAT:** Enefit and Neste report 21 % on top of the price, Kaunas reports prices incl. VAT. For stations run by Inbalance grid the VAT rate is
  mostly missing. OCPI defines prices as excl. VAT, and with 21 % they match published prices: 0.29 and 0.30 €/kWh in Vilnius
  (madeinvilnius.lt) and 0.46 €/kWh on state roads (alkas.lt). For the other stations of Inbalance grid this is an assumption.
- **Vilnius, Via Lietuva:** run by Inbalance grid and recognised by the network in the station name.
- **Kaunas:** run by Stuart Energy, recognised by the owner. Every session costs an extra 0.23 €.
- **Inbalance grid:** most sites have the same AC price, but the range is wide. About a third of the DC connectors have no price in the register.

### Notes on single operators

- **Elektrum Drive:** the page does not mention VAT, and its lower end of 0.31 €/kWh equals an offer at 14 locations until 2027-01-06.
  The register has higher prices for most stations (0.30-0.55 €/kWh, VAT not stated), perhaps for payment without the app.
- **Lidl:** the register has 0.30 and 0.36 €/kWh excl. VAT, which matches the website.
- **Eleport:** the page with "new prices" (`/lt/naujos-eleport-kainos/`) is from October 2025 and outdated.

## Missing

- **Circle K:** no page on charging prices found on circlek.lt, not an operator in the register.
- **Viada:** website answers with 403, not an operator in the register.
- **Tesla:** website answers with 403, not in the register.
- **Enefit, own website:** answers with 403. A discount for energy customers is therefore missing.
- **Neste, own website:** robots.txt excludes ClaudeBot, so it was not read. Only 3 stations.
- **Stuart Energy:** platform for many owners who set their own prices, 0.16-0.50 €/kWh, some with a session fee. Only Kaunas is listed.
- **Įkrautas:** about 60 AC stations of many owners with their own prices and session fees. robots.txt excludes ClaudeBot from the website.
- **Stova:** no website found (stova.lt does not answer), registered as an operator but without stations in the register.
- **Virši, EV Infrastruktūra:** no prices on the page of Virši or in the register. **Gelvybė:** a single station.
- **Allego:** its page has no price for Lithuania.
- **Ignitis ON, plan Sumanus:** temporary offer for new energy customers until 2027-03-31.
- **Elektrum Drive, monthly invoice:** 5 % discount, but only from the second month and depending on the energy charged in the previous month.
- **Prices without registration:** not stated separately by Ignitis ON, Eldrive, Elektrum Drive and Eleport.
- **Lidl Plus prices:** only in the app.
- **Blocking fees** except for Ignitis ON and IONITY: not stated on the pages used, and not evaluated in the register.

Not used as a source: degalukaina.lt and pigiausidegalai.lt exclude AI crawlers and forbid copying. ikrovimo-kaina.lt allows automated
reading, but takes its data from the same register.
