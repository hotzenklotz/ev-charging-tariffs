# France: sources and gaps

All prices come from the operators' own websites (`scraped`), in EUR incl. VAT, for their own network.

| Provider | Page | Method |
|---|---|---|
| Allego, Atlante, Electra, Fastned, IONITY | see `src/operators` | Shared pages for all countries |
| ENGIE Vianeo | [Prices](https://www.engie-vianeo.com/tarifs-recharge-voiture-electrique/), [subscription](https://www.engie-vianeo.com/abonnement-recharge-voiture-electrique/) | HTML, only the block for France |
| Lidl | [Prices](https://www.lidl.fr/c/tarifs-bornes/s10027299), [Lidl Plus](https://www.lidl.fr/c/e-mobilite/s10037236) | HTML |
| TotalEnergies | [Service stations](https://services.totalenergies.fr/particuliers/energies-vehicules/electrique-rechargeable/pourquoi-choisir-electrique-totalenergies), [option Zen](https://chargeplus.totalenergies.com/fr/optionzen/) | HTML, Zen calculated from the discount |
| IZIVIA Fast (McDonald's), IZIVIA Express, IZIVIA Grand Lyon | [Fast](https://izivia.com/installation-bornes-de-recharge/izivia-bornes-recharge-ultra-rapide-mcdonalds-france), [Express](https://izivia.com/installation-bornes-de-recharge/izivia-express), [Grand Lyon](https://izivia.com/installation-bornes-de-recharge/lyon-borne-de-recharge) | HTML |
| Le Plein (Auchan, Decathlon, Leroy Merlin) | [Prices](https://leplein.fr/), [help](https://aide.leplein.fr/fr/category/paiement-et-facturation-1snrdcq/) | HTML |
| Plug Inn fast charge (Renault) | [Network](https://www.renault.fr/solutions-de-recharge/plug-inn-fast-charge.html), [charge pass](https://www.renault.fr/solutions-de-recharge/charge-pass.html) | HTML |
| eborn (south-east) | [Prices](https://eborn.fr/tarifs/) | HTML |
| Ouest Charge (Brittany, Pays de la Loire) | [Prices](https://ouestcharge.fr/tarifs-borne-ouest-charge/) | HTML, range over the departments |
| MObiVE (Nouvelle-Aquitaine) | [Prices](https://mobive.fr/nos-offres-et-tarifs/) | HTML |
| Métropolis (Grand Paris) | [Prices](https://www.metropolis-recharge.fr/) | HTML |
| Belib', E.Leclerc, Driveco, Freshmile, Powerdot, Tesla | `src/providers/fr/manual/`, `src/operators/manual/` | Manual (bot/CAPTCHA blocks, `robots.txt`, or app-only tariffs) |

## Limits of the data

- **Lidl:** The app price is reduced "for a limited time" without a stated end. The regular price is stored, the reduced one is in the notes.
- **ENGIE Vianeo:** The page only states "starting at" prices for motorways. The night offer at selected stations is missing.
- **TotalEnergies:** The two pages on Zen name different limits for high power (from 50 kW and over 100 kW). The limit of the option Zen page (from 50 kW) is used.
  According to the press, some motorway stations cost more than the published range.
- **eborn "Abonné au forfait"**, a monthly fee including 250 kWh, does not fit the schema.
- **Métropolis "Liberté"** has an annual fee but the same prices as without a subscription.
- **IZIVIA Grand Lyon:** Stations up to 24 kW are billed per hour, which does not fit the schema.
- **Ouest Charge:** The fee per minute differs per department and is missing. The page has no prices for four departments.
- **Atlante:** only the AtlanteGo subscription is published on the website; prices without a subscription differ per station and are only in the app. `src/certificates.ts` supplies the missing public intermediate certificates for `atlante.energy`.
- **MObiVE:** The different prices of the department 64 are missing.

## Missing

| Operator | Reason |
|---|---|
| Tesla, E.Leclerc, Belib' (Paris), bp pulse | Website rejects bots (HTTP 403 or captcha) |
| Powerdot | No price on the pages checked, robots.txt excludes the tariff pages |
| Shell Recharge | Prices are only in an Excel file, `fetchText` reads text only |
| Zunder | Prices are now shown per station. The page still contains an outdated price table |
| Révéo (Occitanie) | Prices differ per department and are not in the text of the page |
| Driveco, Freshmile, Bump | No price found on the website |
| Carrefour, Intermarché, Electric 55 | No price page of their own found. Some Carrefour stations are run by Allego and Driveco |
| Stations-e | Prices are readable, but the network is small |

Third-party sources checked and not used:

- **Bevolt** started a monthly price survey in December 2026. It is running text in its first edition, and some prices are only "according to
  surveys". It could cover Powerdot, Atlante and Zunder once it has proven to be updated regularly.
- **lodmi.com** was last updated in October 2026 and contradicts Bevolt on Powerdot.
