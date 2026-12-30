# Spain: sources and gaps

All prices come from the operators' own websites (`scraped`), in EUR, for their own network on the mainland. The Canary Islands have
another tax and time zone and are not covered.

| Provider | Page | Method |
|---|---|---|
| Allego, Atlante, Electra, Fastned, IONITY | see `src/operators` | Shared pages for all countries |
| Repsol | [Pago por recarga](https://www.repsol.es/particulares/vehiculos/movilidad-electrica/pago-por-recarga/), power of the speeds from an [article](https://www.repsol.es/particulares/asesoramiento-consumo/recarga-electrica/) | HTML |
| Wenea | [Tarifas](https://wenea.com/carga-con-wenea/tarifas-de-carga/), [suscripciones](https://wenea.com/suscripciones/) | HTML |
| ACCIONA | [Recarga](https://recarga.acciona.com/es) | HTML |
| Endolla Barcelona | [Tarifas](https://endolla.barcelona/es/tarifes) | HTML |
| Eranovum | [Nuestras tarifas](https://eranovum.energy/es/nuestras-tarifas/) | HTML, only the block for Spain |
| Endesa X Way | [Tarifas](https://www.endesaxway.com/es/es/nuestra-oferta/app-endesaxway-servicio-recarga/tarifas) | HTML, only fee and discount of e-Smart |
| Zunder | [Suscripciones](https://www.zunder.com/suscripciones/) | HTML, only the fees |
| Iberdrola / bp pulse, Moeve, Powerdot, Tesla | `src/providers/es/manual/`, `src/operators/manual/` | Manual (websites reject bots or disallow tariff pages in `robots.txt`) |

## Limits of the data

- **VAT:** Repsol, Wenea and Eranovum do not mention VAT next to their prices. They address consumers, so the prices are taken as incl. VAT.
- **Repsol:** The mobility plans (a fixed amount of kWh for 30 days) do not fit the schema, and Repsol's pages state different prices for them.
  Between 22 and 50 kW no price is stated.
- **Wenea MyStation** costs less at one station of the customer's choice, see the notes. The energy prices are those at all other stations.
- **Endesa X Way:** Prices per kWh are only in the app. A tariff sheet linked by a third party is a PDF.
- **Zunder:** Prices change per station and time. Another page of Zunder still shows an old price table with an old subscription fee, it is not used.
- **Endolla:** The subscription for motorcycles is missing. The page does not say whether the 10 minutes of grace are charged once they are over.
- **Atlante:** only the AtlanteGo subscription is published on the website (valid from 2027-01-01; until then the parser returns no tariff because the Spanish page no longer states the old price). Prices without a subscription are only in the app. `src/certificates.ts` supplies the missing public intermediate certificates for `atlante.energy`.
- **Eranovum:** The idle fee at AC stations with low occupancy starts later than the stored rule, see the notes.

## Missing

| Operator | Reason |
|---|---|
| Iberdrola and Iberdrola \| bp pulse, Tesla, El Corte Inglés, Carrefour | Website rejects bots (HTTP 403). Iberdrola is the largest network of the country |
| bp | Error page instead of `robots.txt` |
| Moeve (formerly Cepsa) | `robots.txt` is readable, but the sitemap it names answers with HTTP 403 |
| AMB (Barcelona area) | Bot challenge |
| Powerdot | No price on the pages checked, `robots.txt` excludes the tariff pages |
| TotalEnergies, Galp, Plenergy, Ballenoil | No price on the pages checked |
| EDP, Shell Recharge, Lidl, Mercadona, Petroprix | No price page found |
| Etecnic, Feníe Energía, Ibil | No price for public charging on the pages checked |
| easycharger | Website not reachable |
| MELIB (Balearic Islands) | Prices are set per municipality |

Third-party sources checked and not used:

- **testcoches.es** has dated price tables of eleven networks and would close most gaps (Iberdrola, Endesa, Moeve, Atlante, Zunder, Tesla). Its
  legal notice allows quoting a fragment with a link, but its editorial policy says "Queda prohibida su reproducción total o parcial sin autorización expresa".
- **cuandocargo.es** forbids "extracciones masivas de datos automatizadas (scraping)" and allows personal use only.
- **renault.es** only allows reproduction for strictly personal use.
- **REVE** (mapareve.es), the official register, shows prices per charge point. The page is empty without JavaScript, so its terms could not be read.
