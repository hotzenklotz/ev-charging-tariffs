# Greece

Prices incl. 6 % VAT, checked on 2026-12-30.

| Provider | Page | Method |
|---|---|---|
| DEI blue (PPC) | Ad hoc: public register [MYFAH](https://electrokinisi.yme.gov.gr/public/HelpMyfah/PublicData/). Registered: [comparison of gocar.gr](https://www.gocar.gr/news/feed/39860,ereyna_diktyo_fortiseis_f8hnotera_hlektr.html) | Third party: open data and HTML |
| incharge (nrg, also at Avin and Shell) | <https://www.incharge.gr/el/drivers-club/> | Provider's website, from HTML. The night price is calculated from the stated discount |
| Chargespot (Protergia) | <https://chargespot.gr/times-fortisis/> | Provider's website, from the data file behind the page |
| EKO Charge&Go (formerly ElpeFuture, also at bp) | As for DEI blue | Third party: open data and HTML |
| Joltie, Blink Charging Hellas | Comparison of gocar.gr | Third party: HTML |
| Electrip | <https://electripglobal.com/el/driver> | Provider's website, from HTML |
| AthensCharge (City of Athens) | <https://athenscharge.cityofathens.gr/> | Provider's website, from HTML |

## Remarks

- **MYFAH** is the register of the Ministry of Infrastructure and Transport. Operators must report their stations and ad hoc prices to it.
  It is open data under CC BY 4.0 according to [data.gov.gr](https://data.gov.gr/dataset/dimosios-prosvasima-simeia-fortisis), two zip files with about 2.5 MB per day are read.
  Prices are per connector and excl. VAT, as defined by the OCPI specification the ministry refers to, with the VAT rate next to them.
  This was checked with Chargespot and incharge: converted and rounded, their entries match the prices incl. VAT on their websites, except for the motorway price of incharge.
  Only prices that apply at a tenth or more of the connectors of a power class count. The parser fails if an operator has not reported anything for 14 days.
- **gocar.gr** updates its comparison in the same article, last on 2026-12-04. The parsers need review if it is older than 90 days.
  Its prices for incharge, Electrip and AthensCharge match the operators' websites, those for Chargespot were outdated after two weeks.
  Its terms of use do not restrict automated reading or the use of prices. Member prices of DEI blue and EKO are only used if the surcharge without
  registration stated there leads to the price in the register.
- For EKO this is not the case from 50 to 150 kW, where most of its fast chargers are, so there is no member price for them.
- The register lists two ad hoc prices for DEI blue below 150 kW (0.57 and 0.64). gocar.gr confirms the lower one.
- incharge and Electrip charge for staying connected after charging, but do not state the amount.

## Missing

- **DEI blue bluePass** (monthly subscription with included energy): deiblue.gr and dei.gr reject bots.
- **Tesla:** website answers with 403, prices differ per location and time.
- **PlugQ:** the sources contradict each other. The register has 0.44, 0.53 and 0.69 €/kWh under the name "PlugQ Roaming", gocar.gr lower prices that depend on the time of day. The website refers to the app.
- **EVziiin:** two different prices for the same kind of charger in the register, partly without a VAT rate. The website refers to the app.
- **EV Loader:** platform for the stations of many owners who set their own prices.
- **Fortizo:** charges by time or package, differs per station.
- **Lidl:** free of charge for customers for a limited time according to goev.gr, which the schema cannot express. No prices in the register.
- **bp pulse, Shell Recharge:** no networks of their own found in the register. Stations at bp belong to EKO Charge&Go, those at Shell mostly to incharge. bp.com answers with 403.
- **HERON Pulse:** price list only as PDF, few stations in the register.
- **ChargePlus, Open Mobility, Fysiko Aerio, TotalEnergies, EcoCharge:** fewer than 100 charging points each in the register. For ChargePlus it also lists a fee per session that gocar.gr does not mention.
- **Supermarkets (AB Vassilopoulos, My Market, Masoutis, Sklavenitis):** no networks of their own in the register, the chargers there are mostly run by DEI blue (AB, Sklavenitis) and incharge (My Market, Masoutis).
- **IONITY, Fastned, Electra, Allego:** Greece is not on their shared price pages.
- Blocking fees of DEI blue, Chargespot, EKO, Joltie and Blink: not stated in the sources used.

Not used as a source: goev.gr copies the prices of the register without adding VAT. valoo.gr forbids collecting its data to build a database.
