# Portugal: sources

All prices are final amounts for the driver incl. VAT, checked on 2026-12-30.

| Provider | Page | Method |
|---|---|---|
| EDP | [Agreement with UVE](https://www.uve.pt/page/protocolo-edp-uve-preco-fixo/) | Third party, HTML: the drivers' association UVE publishes the price its members pay at EDP's stations |
| Atlante | [Tarifas de energia](https://atlante.energy/pt-pt/tarifas-de-energia/), [myAtlante](https://atlante.energy/pt-pt/myatlante-app/) | Provider's website, from HTML |
| Continente | [PlugNow](https://plugnow.pt/continente-plug-charge-precos/) | Third party, HTML: Continente's own page rejects bots (403) |
| IONITY | see `src/operators` | Provider's website, from HTML |
| Enable Mobility | [Condutores](https://www.enable-mobility.com/condutores) | Provider's website, from HTML |
| Galp, EDP (ad hoc), Iberdrola / bp pulse, Moeve, Powerdot, Tesla | `src/providers/pt/manual/`, `src/operators/manual/` | Manual (bot blocks, `robots.txt`, or only CEME energy part published on website) |

## How prices work in Portugal

On the MOBI.E network a driver with a charge card pays the energy price of the card issuer (CEME) plus the fee of the station operator (OPC), network
fees (TAR), the MOBI.E fee (EGME), electricity tax (IEC) and VAT. The pages of EDP, Galp, Repsol, Prio, Via Verde and others only state the energy
part, which is roughly half of the final amount or less. Such prices are left out. Decree-Law 93/2025 reformed the system, but according to PlugNow
the transitional period lasts until 2027-12-31, so cards still work this way. Usable are all-inclusive prices: ad hoc payment and single prices.

## Remarks

- **EDP:** only the price for UVE members. It applies from 2027-01-01 to 2027-03-31. Before that the parser returns no tariff, because the page
  no longer states the old price, afterwards the status becomes `needs_review`.
- **Atlante:** the prices with app and with AtlanteGo apply from 2027-01-01 and are added on that day, for the same reason. The ad hoc prices have no date
  on the page.
- **Continente:** PlugNow states when it last compared the prices with Continente's page. After 60 days the status becomes `needs_review`.
- **Atlante, Enable Mobility:** their servers send an incomplete certificate chain. `src/certificates.ts` adds the missing public
  intermediate certificates (needs Node 24.5), verification stays on. If a site changes its certificate authority, its status becomes `error`.
- **Enable Mobility:** the opening offer at the station in Maia is left out.

## Missing

- **MOBI.E register (all operators):** the ad hoc prices reported to it are the only source for many operators. combustivel.com.pt shows the median per
  operator and says it includes VAT, but this is evidently wrong: its values are lower than the operators' own prices by the VAT of 23 %, e.g. at
  IONITY (0.51 instead of 0.63) or Enable Mobility (0.37 instead of 0.46). At some operators they are even lower and do not look like a full price
  (Repsol 0.05). No page found states clearly that the values exclude VAT, so they are not converted.
- **Galp:** largest operator, no ad hoc price on its website. PlugNow's [barometer](https://plugnow.pt/barometro-precos-carregamento-dezembro-2026/)
  reports a median of 0.738 €/kWh at the terminal incl. VAT, but mixes AC and DC and has a new address every month.
- **EDP without UVE:** 0.49 €/kWh for energy customers was a promotion from 21 to 31 December 2026. Otherwise only the energy part is public.
- **Moeve (Cepsa):** 0.50 €/kWh all-inclusive is a campaign until 2026-12-31. No price for the time after that found.
- **Powerdot:** robots.txt excludes the tariff pages (`/*/tariffs`), prices differ per station.
- **Tesla, Iberdrola / bp pulse, Mercadona:** websites reject bots (403), including robots.txt.
- **Zunder:** the price table now refers to the price of each station. An article from the opening of a station states 0.59 €/kWh for Portugal,
  but may be outdated, and the same website still shows other old prices.
- **Repsol, Prio, Via Verde, Helexia:** no all-inclusive price at their own stations on the pages checked.
- **Telpark:** the website only mentions a discount in the app, the price itself is only in the press.
- **Lidl:** according to the press its stores use stations of Galp. No price of its own found.
- **EMEL (Lisbon):** only the fee of the station is public, mostly per minute.
- **KLC:** taken over by Atlante.
- **Goldenergy, miio, EVIO:** charge cards for stations of other operators (roaming).
- **WOWPLUG, Mota-Engil, Mobiletric:** no reachable website found at the addresses tried.
- **Allego, Electra, Fastned:** do not list Portugal.
- Blocking fees of Atlante, of EDP and of Continente's chargers with bank card: not stated on the pages used.
