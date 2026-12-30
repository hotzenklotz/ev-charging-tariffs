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
- An empty `energy` list means the price is not publicly known. It does not mean free.
- `valid_from_basis: "observed"` is the day we first saw a price, not necessarily the day it changed.

## Sources

| Provider | Method |
|---|---|
| Aral pulse, EWE Go, IONITY | Automatic, from HTML |
| EnBW | Prices are only shown as images: changes are detected, a human maintains the values in `manual/enbw-tiles.json` |
| Tesla | The website blocks bots: maintained by hand in `manual/tesla.json`, with a reminder after 45 days |

Missing: ad hoc prices of EnBW and EWE Go, and Tesla prices for other brands without a membership.

## Operation

`npm ci && npm run update` (Node 24 or later), tests with `npm test`.

The workflow runs daily. Price changes arrive as a pull request, problems as an issue. Required once:
*Settings → Actions → General → Allow GitHub Actions to create and approve pull requests*.

No guarantee of accuracy. The price shown in the app or at the station is authoritative.
