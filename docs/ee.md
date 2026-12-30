# Estonia

Prices in EUR incl. VAT. Checked on 2026-12-30.

## Sources

| Provider | Page | Method |
|---|---|---|
| Enefit (Enefit Volt, Eesti Energia) | <https://www.enefit.ee/et/era/avalik-laadimine> | Provider's website, from HTML |
| Eleport | <https://eleport.com/et/laadimine/> | Provider's website, from HTML |
| Ignitis ON | <https://ignitison.ee/hind> | Provider's website, from HTML, range over the stations |
| Alexela | <https://www.alexela.ee/et/e-mobiilsus-avalik-laadimine> | Provider's website, from HTML, range of the dynamic prices |
| Terminal | <https://terminalenergia.ee/elekter/avalik-laadimine/> | Provider's website, from HTML. Prices for customers are calculated from the stated discounts |
| IONITY, Allego | see `src/operators` | Provider's website |
| Elektrum Drive | `src/providers/ee/manual/elektrum.json` | Manual (prices are only shown in the app) |

- **Enefit:** the page also lists prices at Eleport stations, they are roaming and left out. The discounted price above 100 kW by day is
  stated as 0.400 €/kWh, although 10 % off 0.45 € would be 0.405 €. The stated price is used.
- **Eleport:** the time tariff on the page only applies to locations in Riga, for Estonia none is stated.
- **Ignitis ON:** the regular prices are used, not those of the promotion from 1 October to 31 December 2026. Partner stations set their own prices.
- **Alexela:** the time tariff has no value for chargers up to 22 kW. The page only says that the prices apply to the app, payment card and gift card.
- **Terminal:** the class up to 22 kW also contains two 30 kW DC connectors at Tammsaare Ärikeskus.
- **Alexela, Eleport, Terminal** do not mention VAT on the page. The prices are for consumers and taken as incl. VAT.

## Missing

- **Elektrum Drive** (one of the largest networks, also at Coop and Olerex): the page "Laadimisjaamade kaart ja hinnad" lists the stations, but no prices.
  They are only in the app. Customers with an electricity contract and a collective invoice get 10 % off.
- **Neste:** robots.txt of neste.ee excludes ClaudeBot and anthropic-ai, so the website has not been read.
- **Circle K:** the terms of Circle K Charge refer to the app for prices, the website states none. Some stations have chargers of Enefit instead.
- **Olerex:** no prices on the website.
- **Tesla:** the website rejects automated requests.
- **Lidl:** no charging page linked from the home page of lidl.ee.
- **Selver:** the website rejects automated requests.
- **Municipal networks:** none with public prices found.
- **Alexela and Terminal at the home electricity tariff** ("Koduelekter teele kaasa", "Võta kodune elektritariif teele kaasa"): the price per kWh depends on
  the customer's electricity contract. Alexela adds 2.99 € per session.
- **Alexela without app or card:** the page does not state whether the prices also apply to web and terminal payments.
- **Blocking fees of Eleport and Ignitis ON:** not stated on the pages used.

The [price report of Eleport](https://eleport.com/price-report/) has fast charging prices of Elektrum Drive, Neste, Tesla and Circle K in Estonia.
It is not used because it comes from a competitor and only appears about every six months.
