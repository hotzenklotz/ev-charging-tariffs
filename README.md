# EV charging tariffs Germany

Prices of German EV charging providers **at their own stations**, as JSON. No roaming.

| File | Content |
|---|---|
| `data/tariffs.json` | Tariffs with prices, time windows and history |
| `data/status.json` | Last check per provider |
| `data/schema.json` | JSON Schema, generated from `src/schema.ts` |

## Usage

```ts
const url = "https://raw.githubusercontent.com/<owner>/<repo>/main/data/tariffs.json";
const { tariffs } = await (await fetch(url)).json();
```

`priceAt(tariff, { at, current, kw, locationId })` in `src/resolve.ts` returns the matching price.

How to read the data:

- Amounts are in EUR incl. VAT, times are in `Europe/Berlin`.
- `eligibility` says who may use a tariff (`energy_contract`, `membership`, `vehicle`). Missing means anyone.
- If a price rule lacks a field (`current`, `power_kw`, `location`, `time`), it applies regardless of it.
- `time.from > time.to` crosses midnight, `to` is exclusive.
- `precision: "from"` is a "starting at" price, some locations may cost more.
- `precision: "range"` depends on the station and lies between `price` and `price_max`.
- `power_kw`: `over` and `below` are exclusive, `at_least` and `up_to` are inclusive.
- `session_fee` is charged per session on top of the energy price.
- `source.method` is `scraped` (from the provider), `third_party` (automatic, from ADAC or the press), `reviewed` (checked by a human against the page) or `manual`. `source.url` shows where the value comes from.
- A `valid_until` on the last version means the tariff has been discontinued.
- An empty `energy` list means the price is not publicly known. It does not mean free.
- `valid_from_basis: "observed"` is the day we first saw a price, not necessarily the day it changed.

## Sources

| Provider | Method |
|---|---|
| Allego, Aral pulse, Citywatt, EWE Go, Fastned, IONITY, Kaufland, Lidl, Pfalzwerke, TEAG Mobil, Vattenfall InCharge | Provider's website, from HTML |
| ALDI SÜD, Electra, Shell Recharge | Provider's website, from the data or script file behind the page |
| EnBW | Prices are only shown as images. As long as the images are unchanged, the values in `manual/enbw-tiles.json` apply, afterwards those of ADAC |
| E.ON Drive | Website rejects bots: ADAC, ad hoc prices from einfacheauto.de |
| Mer, TotalEnergies | No prices on the website: ad hoc range from einfacheauto.de |
| Tesla | Website rejects bots: membership fee from ADAC. Energy prices differ per location, `manual/tesla.json` only holds one example |

Values from ADAC and einfacheauto.de have `source.method: "third_party"`. Both are updated about once a month, so changes
arrive later than from the provider itself. If a source is not updated for about two months, the status becomes `needs_review`.

### Missing

- **ALDI Nord, Circle K, Comfortcharge, EDEKA:** no reliable public price found. Circle K and Comfortcharge only show it in an app.
- Ad hoc prices of EnBW, EWE Go and Lidl, and Tesla prices for other brands without a membership.
- Temporary promotions, except reduced base fees of Fastned and IONITY.
- Prices at individual locations, including Tesla except for the example Magdeburg-Rothensee.

## Operation

`npm ci && npm run update` (Node 24 or later), tests with `npm test`.

The workflow runs daily. Price changes arrive as a pull request, problems as an issue. Required once:
*Settings → Actions → General → Allow GitHub Actions to create and approve pull requests*.

The workflow updates its own price PR every day. Once you push a commit to it, it leaves the PR alone until you merge or close it.
To correct a wrong price retroactively, keep its `valid_from` and change the value.

No guarantee of accuracy. The price shown in the app or at the station is authoritative.
