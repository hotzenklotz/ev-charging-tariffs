# Latvia

Prices in EUR incl. VAT. Checked on 2026-12-30.

## Sources

| Provider | Page | Method |
|---|---|---|
| Elektrum Drive (Latvenergo) | <https://cenotava.lv/elektroauto-uzlade/elektrum-drive> | Third party: range over the stations |
| Ignitis ON | <https://ignitison.lv/cenas> | Provider's website, ranges |
| Eleport | <https://eleport.com/lv/uzlade/> | Provider's website |
| Enefit | <https://cenotava.lv/elektroauto-uzlade/enefit> | Third party |
| Virši | <https://cenotava.lv/elektroauto-uzlade/virsi> | Third party |
| IONITY | see `src/operators` | Provider's website |

**cenotava.lv** is a private comparison site, used only for operators whose own website shows no prices or cannot be read. Each page
states when the prices were last checked, normally the same day. The parsers fail if that is more than 14 days ago. robots.txt only excludes
`/admin`. The terms (<https://cenotava.lv/privatums>) allow republishing the site's own content if Cenotava.lv is named with a link, so every
tariff has it in `notes` and `source.url`. Automated copying of the whole site or a substantial part of it needs consent, therefore only the
price summary of three operators is read, not the lists of stations. Rights to source data stay with their owners. The prices of Elektrum come
from the national access point (CC0), those of the others from their websites. On the day of the check its prices for Ignitis ON and
Eleport matched the websites of both.

- **Elektrum Drive:** elektrum.lv allows reading, but its pages on public charging only state the 5 % discount for postpaid customers and
  its condition, one charging session in the previous month. They need cookies, otherwise the server redirects endlessly.
- **Ignitis ON:** the classes refer to the power of the station. The price page states the blocking fee for all DC chargers. An article of
  2026-08-06 names five stations and a gradual extension to the others. Also operates the chargers at most Lidl stores.
- **Eleport:** lists the stations with other prices and those with a blocking fee. For Croatia and Slovenia the page has separate prices
  without registration, for Latvia it has not.
- **Enefit:** the source assigns the prices to AC, DC below 150 kW and DC from 150 kW. Its station list shows chargers with 120 kW at either price,
  so the real limit seems to be lower. Some stations are cheaper. "from" is used because of these differences.

## Missing

- **e-mobi (CSDD):** charges per minute, which the schema cannot represent. The price is loaded later on the website.
- **Neste:** robots.txt of neste.lv excludes ClaudeBot and anthropic-ai. cenotava.lv only has a temporary night price.
- **Virši website:** robots.txt excludes ClaudeBot and anthropic-ai, hence the third party. No price for AC is published there.
- **Enefit website:** answers with a bot challenge (403). enefitvolt.com is unavailable (503).
- **Tesla:** the website rejects automated requests, prices differ per station and time.
- **Circle K, Lidl:** no network of their own. Circle K has chargers of Elektrum, e-mobi and IONITY, Lidl those of Ignitis ON and Eleport.
- **Viada:** no page about charging in the sitemap, none mentioned under services.
- **Municipal networks:** no large one found, only single chargers with prices in local regulations or notices (Ādaži, Cēsis).
- **Blocking fees of Elektrum, Enefit and Virši:** not stated in the source.
- **National access point** (<https://www.transportdata.gov.lv>): license CC0, according to cenotava.lv also with prices (Elektrum, IONITY), but
  downloading the dataset and the API require an account.
- **autopase.lv:** bot challenge. **electroauto.lv:** robots.txt excludes anthropic-ai.
