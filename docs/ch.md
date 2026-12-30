# Switzerland

Prices in CHF incl. VAT, last compared with the pages on 2026-12-30.

## Sources

| Provider | Page | Method |
|---|---|---|
| JOYA | [joya.ch](https://joya.ch/de/privat/angebot) | Website, HTML. The credit card price is calculated from the stated discount of JOYA free |
| Shell Recharge | [shell.ch](https://www.shell.ch/de_ch/laden/ladetarife-fuer-ihr-elektroauto.html) | Website, from the data file behind the page |
| M-Charge (Migros, Migrol) | [migrol.ch](https://www.migrol.ch/de/rund-ums-fahrzeug/e-ladestationen/oeffentliche-ladestationen/), blocking fee from the [blog](https://www.migrol.ch/de/blog/m-charge-preise/) | Website, HTML |
| Lidl | [lidl.ch](https://www.lidl.ch/c/de-CH/e-ladesaeulen/s10023632) | Website, HTML |
| SOCAR Charge | [socarenergy.ch](https://www.socarenergy.ch/de-ch/fuer-private/elektromobilitaet_1.html) | Website, HTML |
| IWB (Basel) | [iwb.ch](https://www.iwb.ch/servicecenter/oeffentliches-ladenetz/allmend-basel) | Website, HTML |
| AMAG (autoSense) | [autosense.ch](https://www.autosense.ch/en/lade-app/promotions) | Website, HTML |
| Electra, Fastned, IONITY | see `src/operators` | Shared parsers |
| evpass, AGROLA, AVIA VOLT, Tesla | `src/providers/ch/manual/`, `src/operators/manual/` | Manual (`robots.txt`, bot blocks, or per-station app prices) |

JOYA is the joint brand of MOVE, GOFAST, Swisscharge and the charging network of Energie 360° since autumn 2026.
Their old price pages are partly still online but no longer used.

## Limits

- JOYA states maximum prices, some locations are cheaper. Blocking fees are only shown per location.
- M-Charge writes "< 22 kW", "< 64 kW", "< 200 kW". This is read as "up to", because the network consists of 22 kW and faster stations.
- SOCAR: the lower price applies off the motorway, the higher one on it. Only the price with the SOCAR Card is published.

## Missing

- **evpass:** robots.txt disallows the whole site. It belongs to Shell, the prices of Shell are included.
- **eCarUp:** website answers automated requests with 401. Station owners set the prices.
- **AGROLA, Tesla:** AGROLA refers to its app for prices, Tesla's website rejects bots. The overview of pv-strom.ch has both, but answers GitHub Actions with 403.
- **AVIA VOLT, plug'n roll:** no uniform price according to the FAQ of AVIA VOLT, only per station in the app. Third parties only quote roaming prices.
- **Coop, Coop Pronto:** no price on the website. Stations belong to the network of JOYA, which only says that they are cheaper.
- **ALDI SUISSE:** according to its press releases, stations are operated by GOFAST, now JOYA.
- **ewz (Zurich):** website does not answer automated requests.
- **SIG (Geneva):** the website only states the annual fee of the card, prices per kWh are in a PDF.
- **ewb (Bern):** refers to the former tariffs of MOVE.
- **BKW, CKW, EKZ, Primeo Energie:** no public charging price found in the sitemap of their websites. Romande Energie: website under maintenance.
- **St.Galler Stadtwerke, city of Winterthur:** prices are readable, but there are only three locations each.
- Prices of roaming apps such as Z Volt, TCS eCharge and EnBW.
