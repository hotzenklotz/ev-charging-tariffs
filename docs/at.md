# Austria

All prices are in EUR incl. 20 % VAT, as the pages state. Allego, Electra and IONITY come from the shared parsers in `src/operators`.

| Provider | Page | Method |
|---|---|---|
| Wien Energie (incl. the former ELLA network) | [Tanke-Tarife](https://www.wienenergie.at/privat/produkte/e-mobilitaet/tanke-tarife/) | HTML, direct payment only |
| EVN | [E-Mobilität Tarifübersicht](https://www.evn.at/home/e-mobilitaet/e-mobilitaet-tarifuebersicht) | HTML |
| SMATRICS EnBW | [Tarife](https://smatrics.com/de/laden/tarife), [Direct-Tarife](https://smatrics.com/de/laden/direct-tarife) | HTML |
| OMV eMotion | [eMotion Tarife](https://www.omv.at/de/mobilitaet/e-mobilitaet/omv-emotion-tarife) | HTML |
| Shell Recharge | [Ladetarife](https://www.shell.at/laden/ladetarife-fuer-ihr-elektroauto.html), [e-Deal](https://www.shell.at/laden/shell-recharge-e-deal-e-auto-gnstiger-laden.html) | Data file behind the page |
| Kelag | [Laden unterwegs](https://www.kelag.at/privatkunden/laden-unterwegs.htm) | HTML |
| Energie AG Oberösterreich | [Ladekarte](https://www.energieag.at/privat/elektromobilitaet/unterwegs-laden/ladekarte) | HTML |
| Energie Steiermark | [Mobilitätskarte](https://www.e-steiermark.com/privat/produkte/e-mobility/lade-app/) | HTML |
| Salzburg AG | [Ladetarife](https://www.salzburg-ag.at/e-mobilitaet/ladeloesungen/ladestationen/ladetarife.html) | HTML |
| LINZ AG | [Ladetarife](https://www.linzag.at/portal/de/privatkunden/unterwegs/e_mobilitaet_1/unterwegs_laden/ladetarife), [Direktbezahlen](https://www.linzag.at/portal/de/privatkunden/unterwegs/e_mobilitaet_1/unterwegs_laden/direktbezahlen) | HTML |
| TIWAG | [TIWAG mobil](https://www.tiwag.at/privat/e-mobilitaet/produkt/tiwag-mobil/) | HTML |
| IKB (stations of e-laden Tirol) | [Tarife](https://www.ikb.at/energie/e-mobilitaet/e-ladekarte-e-lade-app-e-tarife) | HTML |
| illwerke vkw | [Ladetarife](https://www.vkw.at/ladetarife) | HTML |
| Burgenland Energie | [E-Mobilitätstarif](https://burgenlandenergie.at/de/privat/e-mobilitaetstarif/) | HTML |
| ÖAMTC ePower | [ÖAMTC ePower](https://www.oeamtc.at/oeamtc-epower/) | HTML |
| da emobil | [Tarife/Roaming](https://www.da-emobil.com/laden-tarife/tarife-roaming/) | HTML |

## Conventions

- Discounts and reduced base fees for energy customers of the operator are in `notes`, the base fee is the one everybody pays.
- Temporary promotions are not applied: the discount of vkw and the waived base fees of Energie Steiermark are only in `notes`.
- EVN charges its idle fee from the end of charging. The schema counts from the start of the session, so the status is `unknown`.

## Missing

Operators:

- **Lidl:** the page of lidl.at gives "ab 0,35 €" for DC, while a press release of Lidl from April 2026 gives 0.29 €. AC is missing on the page. It is unclear which one is right.
- **Hofer:** no page about charging found in the sitemap. Regional energy suppliers take part in building the stations.
- **SPAR, Tesla, bp pulse:** the websites reject automated requests (403).
- **Mer:** no prices on the charging pages of the website.
- **MOON:** no page with prices found.
- **Fastned:** its shared page has no prices for Austria.
- Smaller municipal networks were not checked.

Tariffs of the operators above:

- **Billed per minute:** Tanke ZEIT of Wien Energie, the minute tariff of Burgenland Energie for stations without calibrated meters, and old contracts of EVN. The schema only has prices per kWh.
- **Wien Energie, Tanke kWh GO, SMART and PRO:** the prices are loaded later by a calculator and are otherwise only in PDFs.
- **Ad hoc prices** of EVN, SMATRICS EnBW, Energie AG, Energie Steiermark, Salzburg AG, TIWAG, IKB, vkw, Burgenland Energie and da emobil: not found on the pages read. SMATRICS EnBW and Burgenland Energie refer to the station or the payment page.
- **Fanclub Ladetarif of Burgenland Energie:** only given as a price per 100 km with a converted "from" price.
- **OMV eMotion at AC stations:** not in the price table.
- **WORK + PUBLIC and E-MOBILITY READY of vkw:** need an employer or a residential building that takes part. In public they cost the same as PUBLIC.
- **Business tariffs and roaming prices:** out of scope.
