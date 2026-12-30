# Italy

Prices incl. VAT. All sources are the operators' own websites, read from the HTML.

## Sources

| Provider | Page | Method |
|---|---|---|
| Enel (Enel On Your Way, formerly Enel X Way) | [Tariffe e abbonamenti](https://www.enel.it/it-it/mobilita-elettrica/tariffe-abbonamenti) | HTML |
| Plenitude On The Road (formerly Be Charge) | [Tariffe](https://eniplenitude.com/mobilita-elettrica/tariffe-ricarica-auto-elettrica) | HTML |
| Ewiva | [FAQ](https://ewiva.com/help/FAQ/): price with a bank card | HTML |
| Powy | [Costi di ricarica](https://powy.energy/ricarica-veicolo/costi-di-ricarica/) | HTML |
| Electrip | [Driver](https://electripglobal.com/driver), limit between DC and HPC from a [guide](https://electripglobal.com/blog/ricarica-auto-elettrica-come-funziona) | HTML |
| Free To X (motorways) | [Pagamento con carta](https://freeto-x.it/metodi-di-pagamento/pagamento-con-carta-di-credito/), power of the DC chargers from an [article](https://freeto-x.it/articolo/come-funzionano-le-colonnine-di-ricarica-auto-elettriche/) | HTML |
| Neogy (Alperia, Dolomiti Energia) | [Direct payment](https://www.neogy.it/rete-di-ricarica/direct-payment.html) | HTML |
| Duferco Mobility | [Servizi di ricarica](https://dufercoenergia.com/dufercomobility/servizi-ricarica/) | HTML |
| IONITY, Electra, Allego, Fastned | See `src/operators` | See there |

## Remarks

- **Enel, HPC at night:** the page shows the same price by day and by night. The PDF price list of 1 December 2026 states 0.61 instead of
  0.82 €/kWh from 21:00 to 7:00. The data follows the page, PDFs are not supported.
- **Enel, idle fee:** only in the PDF, and only at some stations, so the status is `unknown`.
- **Enel and Plenitude** do not mention VAT on the page. The PDF of Enel confirms that it is included.
- **Ewiva** becomes part of Enel on 1 January 2027 and its website will move to enel.it step by step. The parser will then fail.
  Enel's tariffs already apply at Ewiva stations.
- **Plenitude** may charge a different price at some stations, depending on the agreement with the site.
- **Neogy and Duferco** do not state on the page where "Fast" ends and "Hyper" or "Ultra Fast" begins, so DC is a range between the two prices.
  Other pages of Duferco contradict each other (50 or 100 kW).
- **Neogy:** the page was last edited in August 2025. Dolomiti Energia states the same prices for its card until 31 December 2026.
- **Duferco:** the English page still shows 0.52 instead of 0.56 €/kWh off-peak. It is older than the Italian one, which is used.
- **Free To X** charges extra for parking after charging, but the page does not state the amount.

## Missing

| Operator | Reason |
|---|---|
| Subscriptions with a kWh package: Enel Urban, Traveler and Explorer, Plenitude Smart, Fast and Open Road, packages of Electrip | Monthly fee including a number of kWh, no price per kWh |
| Atlante | Server sends an incomplete certificate chain, Node.js refuses the connection. The English page states AtlanteGo for Italy: 9.99 € per month and 0.49 €/kWh. The Italian one also shows 0.34 €/kWh, probably the Spanish price. Prices without a subscription are only in the app |
| A2A E-moving | Website was down for maintenance on 30 December 2026, worth another try |
| Tesla | Website rejects bots (403) |
| Q8 | Bot challenge |
| Alperia, Hera | robots.txt excludes AI crawlers, not checked further |
| Lidl | Page about charging without a price |
| IP | No page about charging prices in the sitemap |
| Iren, Acea, Repower | No price found on their websites |
| evway (Route220) | Prices only in the app |
| Dolomiti Energia | Card for the network of Neogy and roaming, no network of its own |
| Esselunga | Website could not be reached, stations are run by other operators |
| Ad hoc prices of Enel, Plenitude and Duferco, app prices of Free To X | Not stated on the pages used |

Third-party sources not used: the price observatory of Adiconsum is a PDF, and the comparison of newsauto.it would only add AtlanteGo
(its terms of use were not checked).
