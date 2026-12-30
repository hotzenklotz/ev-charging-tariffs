# EV charging tariffs

Prices of EV charging providers in Germany and other European countries **at their own stations**, as JSON.
For Germany also the roaming tariffs of car makers. Updated daily without manual steps.

| File | Content |
|---|---|
| `data/<country>.json` | Tariffs of a country with prices, time windows and history, `<country>` is the ISO 3166-1 code, e.g. `de` or `at`. `src/country.ts` lists all of them |
| `data/status.json` | Last check per country and provider |
| `data/schema.json` | JSON Schema, generated from `src/schema.ts` |

## Usage

```ts
const url = "https://raw.githubusercontent.com/hotzenklotz/ev-charging-tariffs/main/data/de.json";
const { tariffs } = await (await fetch(url)).json();
```

`priceAt(tariff, { at, timezone, current, kw, locationId, networkId })` in `src/resolve.ts` returns the matching price.

How to read the data:

- Amounts are in the `currency` of the file incl. VAT, times are in its `timezone`. Only `base_fee` can have a `currency` of its own.
- Provider and tariff ids are unique within a country. The same operator has the same id everywhere, e.g. `ionity`.
- `eligibility` says who may use a tariff (`energy_contract`, `membership`, `vehicle`). Missing means anyone.
- `scope` is `own_network` for prices at the provider's own stations and `roaming` for the tariffs of car makers. Filter by it if you do not want roaming.
- Rules with `network` only apply at stations of that operator. `<provider>-partner` stands for the partner network of the tariff, its members are not part of the data.
- If a price rule lacks a field (`current`, `power_kw`, `network`, `location`, `time`), it applies regardless of it.
- `time.from > time.to` crosses midnight, `to` is exclusive.
- `precision: "from"` is a "starting at" price, some locations may cost more.
- `precision: "range"` depends on the station or on demand and lies between `price` and `price_max`.
- `power_kw`: `over` and `below` are exclusive, `at_least` and `up_to` are inclusive.
- `blocking_fee.rules`: after `after_minutes`, `per_minute` is charged up to `max` (null = no limit stated), if `time` is set only within that window.
  The free minutes count from the start of the session, with `after_charging` from the end of charging. If several rules match, only one is charged.
- `session_fee` of a price rule is charged per session on top of the energy price.
- `source.method` is `scraped` (from the provider), `third_party` (automatic, from ADAC or the press), `reviewed` (checked by a human against the page) or `manual`. `source.url` shows where the value comes from.
- A `valid_until` on the last version means the tariff has been discontinued.
- An empty `energy` list means the price is not publicly known. It does not mean free.
- `valid_from_basis: "observed"` is the day we first saw a price, not necessarily the day it changed.

## Sources

Sources and gaps of the other countries: `docs/<country>.md`. Allego, Electra, Fastned and IONITY publish the prices of all
countries on one page, their parsers are in `src/operators`. The following applies to Germany.

| Provider | Method |
|---|---|
| Allego, Aral pulse, Citywatt, EWE Go, Fastned, IONITY, Kaufland, Lidl, Pfalzwerke, TEAG Mobil, Vattenfall InCharge, Berliner Stadtwerke, enercity, Hamburger Energiewerke, LadeVerbundPlus, N-ERGIE, Stadtwerke München, TankE, CUPRA, Elli (Volkswagen) | Provider's website, from HTML |
| ALDI SÜD, Electra, Shell Recharge | Provider's website, from the data or script file behind the page |
| EnBW | Prices are only shown as images. As long as the images are unchanged, the values in `src/providers/de/manual/enbw-tiles.json` apply, afterwards those of ADAC |
| E.ON Drive | Website rejects bots: ADAC, ad hoc prices from einfacheauto.de |
| BMW, Mercedes-Benz | Own website loads the prices later: ADAC |
| Audi, MINI | No readable prices of their own: charge card comparison of einfacheauto.de, which is sometimes out of date |
| Mer, TotalEnergies | No prices on the website: ad hoc range from einfacheauto.de |
| Tesla | Website rejects bots: membership fee from ADAC. Energy prices differ per location, `src/providers/de/manual/tesla.json` only holds one example |

Values from ADAC, einfacheauto.de and similar sources of other countries have `source.method: "third_party"`. Both are updated about once a month, so changes
arrive later than from the provider itself. If a source is not updated for about two months, the status becomes `needs_review`.

### Missing

- **ALDI Nord, Circle K, Comfortcharge, EDEKA:** no reliable public price found. Circle K and Comfortcharge only show it in an app.
- **Qwello, Wirelane:** prices are only shown per station or not at all.
- Hyundai, Polestar and other car makers: only the base fee is public in the sources used.
- Whether a car maker's tariff is open to other brands has not been checked, so `eligibility` is not set there.
- Ad hoc prices of EnBW, EWE Go and Lidl, and Tesla prices for other brands without a membership.
- Temporary promotions, except reduced base fees of Fastned and IONITY.
- Prices at individual locations, including Tesla except for the example Magdeburg-Rothensee.

## Operation

`npm ci && npm run update` (Node 24.5 or later), only some countries with `npm run update -- at ch`, tests with `npm test`.

The workflow runs daily and commits changes straight to `main`, there is nothing to approve. Parsers fail rather than guess, and
amounts outside a plausible range are rejected. In both cases the last known price stays. An issue lists sources that need a review or have failed for three days.
The git history of `data/` shows every change.

To add a provider, put it in `src/providers/<country>/` and list it in the `index.ts` there.
To correct a wrong price retroactively, keep its `valid_from` and change the value.

No guarantee of accuracy. The price shown in the app or at the station is authoritative.
