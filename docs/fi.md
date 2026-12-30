# Finland

Prices in EUR incl. VAT. Checked on 2026-12-30.

## Sources

| Provider | Page | Method |
|---|---|---|
| ABC-lataus (S Group), Lidl, Plugit, Tesla | <https://lataushinta.fi/operaattorit> (DC), <https://lataushinta.fi/operaattorit/tavallinen> (AC) | Third party: range of the prices the operator reported to the open data of Fintraffic |
| K-Lataus (Kesko) | <https://www.k-auto.fi/k-lataus/> | Provider's website |
| Recharge | <https://rechargeinfra.com/fi/hinnat/> | Provider's website |
| Neste | <https://www.neste.fi/yksityisille/asemat/neste-my-uusiutuva-lataus> | Provider's website, usual range |
| St1 | <https://st1.fi/yksityisille/tuotteet/sahkoauton-lataus/hinnasto> | Provider's website, range over the listed stations |
| Autoliitto (automobile club) | <https://www.autoliitto.fi/jasenedut/autoliiton-lataus/> | Provider's website |
| Faast | <https://faast.fi/latauksen-hinta> | Provider's website |
| IONITY, Allego | see `src/operators` | Provider's website |

**lataushinta.fi** is used only for large operators without prices on their own website. It is updated continuously and shows
the prices without app or membership, at noon and at 23:00. The range covers both. The parser fails if the page is older than 14 days.
robots.txt only excludes `/api/` and `/?`, the terms of use do not restrict automated reading or reuse. The data come from
Fintraffic / [digitraffic.fi](https://www.digitraffic.fi/tieliikenne/afir/), license [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
edited by lataushinta.fi. The license requires naming the source, so every tariff has it in `notes`.

- **K-Lataus:** robots.txt of k-lataus.fi reserves the use for AI training, search and reference are allowed. The page redirects to k-auto.fi,
  whose robots.txt has no restrictions. The prices for the partner network (St1, Recharge, IONITY) are roaming and left out.
- **St1:** the price list applies to payment by card. Apps of Virta and K-Lataus have their own prices.
- **Autoliitto, Faast:** paid through Virta, which is only the platform. Motonet still states an older AC price for Faast on one page, faast.fi is used.
- **Plugit:** took over the charging business of Helen in 2026, stations still reported as Helen are not in the range. The range is wide because it also contains workplaces and municipal sites.

## Missing

- **ABC night prices and blocking fee:** both differ per station, the ABC website refers to the app. They are only mentioned in `notes`.
- **Tesla prices for Tesla drivers and members:** not in the open data, the Tesla website rejects automated requests.
- **Lidl Plus prices:** only in the app.
- **Helen:** charging business sold to Plugit on 2026-08-31, the stations are being rebranded step by step. The Helen website states no prices.
- **Virta (Liikennevirta), eParking, Wattery, Evenli, Wolttinen:** platforms or operators for housing companies, municipalities and
  businesses, where prices are set per site. The open data has ranges such as 0.10-0.60 €/kWh.
- **Aimo Charge:** parking operator, 0.20-0.65 €/kWh for AC depending on the car park, only four rapid charging sites.
- **Motolataus (Motonet):** paid with prepaid credit and being replaced by Faast.
- **Fortum:** sold its charging network, now Recharge. **Circle K, Shell:** no Finnish charging website found.
- **Teboil:** the charging page states no prices.
- **Oomi, Turku Energia, Tampereen Energia, Vantaan Energia:** no prices for public charging found on their websites.
- **Vaasan Sähkö, KSS Energia, Kotkan Energia and other local suppliers:** few stations, no price per kWh in the open data.
- **Recharge app prices:** the page says they are better, but not by how much.
- **Temporary promotions** such as the Christmas discounts of K-Lataus and Lidl.
