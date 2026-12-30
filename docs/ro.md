# Romania

Prices in RON, checked on 2026-12-30.

| Provider | Page | Method |
|---|---|---|
| OMV eMotion | <https://www.omv.ro/ro/mobilitate/mobilitate-electrica/abonamente-si-tarife> | Provider's website, from HTML |
| Petrom (OMV eMotion) | <https://www.petrom.ro/ro/mobilitate/mobilitate-electrica/aplicatia-emotion> | Provider's website, from HTML |
| Eldrive | <https://www.eldrive.eu/ro-ro/pricing>, <https://www.eldrive.eu/ro-ro/terms-conditions> | Provider's website, from HTML. The terms state the limit of the subscriptions |
| EVconnect / Voltrelli | <https://evconnect.ro/tarife> | Provider's website, from HTML |
| MOL Plugee | <https://molplugee.ro/ro/tarife> | Provider's website, from HTML |
| E.ON Drive (EDRI) | <https://www.edri.com/ro-ro/tariffs> | Provider's website, from HTML |
| EV Spots | <https://evspots.ro/pret-incarcare/> | Provider's website, from HTML. Table and text have to agree |
| Rompetrol EV-Charge | <https://www.rompetrol.ro/ev-charge> | Provider's website, from the data in a script on the page |
| City of Sibiu (SPADPP) | <https://spadpp.sibiu.ro/Statie_incarcare> | Provider's website, from HTML |
| e-charge (Renovatio), PPC blue, Tesla | `src/providers/ro/manual/`, `src/operators/manual/` | Manual (bot challenges / cookie redirects) |

## Notes

- **OMV and Petrom** belong to the same company and share the app and the plans, but the prices at Petrom stations are lower. That is why they
  are two providers. Both pages have three price levels. OMV calls them "ultra-rapidă", "rapidă" and "semi-rapidă", Petrom does not
  name them. Neither page says from which power they apply or whether the lowest one is AC, so the data contains the range and the notes the single prices.
  The descriptions of three plans repeat a price that differs from the one in the list by 0.03 to 0.05 RON. The data follows the list, the notes mention the difference.
- **OMV:** the page states the fee of 0.35 RON per minute only for ultra fast charging, hence `possible`. The page of Petrom does not mention it.
- **MOL and Eldrive** state prices per "unit" ("unitate"). The terms of Eldrive define it as a kWh. MOL does not define it on its Romanian pages,
  but uses kWh for the same table in Hungary and Slovakia. A question in MOL's FAQ still names prices per session (29 and 44 RON). It is not used.
- **E.ON Drive:** the prices are marked "From". The page writes "RON/kW". It shows a blocking fee of 0 and next to it "no blocking fee for the night price".
  It is not clear whether there is one during the day, so it is `unknown`. The parser fails when a fee other than 0 appears.
- **EVconnect** has lower prices at shopping centres, the data contains the range.
- **Rompetrol** has higher DC prices on motorways, the data contains the range. One card says "22kW DC" with a Type 2 connector, it is taken as AC.
- **EV Spots** calls its two highest prices "Up to 180" and "Ultra fast 180". The higher one is taken to apply above 180 kW.
- **VAT:** OMV (for its fee), Petrom and Eldrive say that VAT is included. The others do not say so next to the prices. They are consumer prices and are taken as including VAT.

## Missing

- **e-charge (formerly Renovatio, now part of OMV Petrom):** one of the largest networks, but e-charge.ro answers with a bot challenge (403).
- **PPC blue (formerly Enel X Way):** also one of the largest networks. The bot protection of ppcblue.ro redirects endlessly without cookies, even for robots.txt.
- **Third-party sources for these two:**
  - pretcarburant.ro has a comparison table, but its terms forbid automated collection outside its API ("Nu este permis: să colectați automat conținutul site-ului").
  - carvolo.ro and economisi.ro exclude AI crawlers in robots.txt. evmarket.ro, lifenews.ro, wall-street.ro and cautimasina.ro refuse automated requests.
  - notateslakiller.com has both networks in an article of 2026-10-05. It has not been updated since then, so it would be outdated by the usual limit of about two months.
  - consuminteligent.ro only has price ranges for the whole market, collected in February 2026.
- **Lidl:** the page about charging names no price.
- **Kaufland:** the pages about charging name no price, only the amount blocked on the card. Some stations belong to e-charge.
- **Tesla:** the website rejects automated requests (403), prices differ per location and time.
- **E.ON Energie România:** eon.ro and eon-drive.ro answer with a bot challenge (403).
- **Electrica:** electrica.ro answers with 403, robots.txt of electricafurnizare.ro excludes all robots that are not named there.
- **Hidroelectrica:** the website did not respond.
- **iHunt EV:** the website answers with a bot challenge (403).
- **ENGIE:** no page with prices for public charging in its sitemap.
- **Cluj-Napoca:** no price on the website of the city in a search for charging stations. According to the press the price was to rise in August 2026.
- **Arad:** only a proposal for a price in a council document (PDF).
- **IONITY, Allego, Electra, Fastned:** their shared pages have no prices for Romania.
