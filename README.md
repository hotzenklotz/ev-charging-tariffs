# EV charging tariffs

Public EV charging tariffs across 31 European countries **at operators' own stations**, as JSON (plus automaker roaming tariffs for Germany). Updated daily.

| File | Content |
|---|---|
| `data/<country>.json` | Tariffs for a country (ISO 3166-1 code, e.g. `de`, `fr`, `es`, `mt`) with prices, time windows, and history |
| `data/status.json` | Last check status per country and provider |
| `data/schema.json` | JSON Schema for the country datasets |

## Usage

```ts
const url = "https://raw.githubusercontent.com/hotzenklotz/ev-charging-tariffs/main/data/de.json";
const { tariffs } = await (await fetch(url)).json();
```

`priceAt(tariff, { at, timezone, current, kw, locationId, networkId })` in `src/resolve.ts` resolves the matching price for a given time, power, and location.

### Reading the data

- **Currency & VAT:** Amounts are in the file's `currency` incl. VAT; times are in its `timezone`. Only `base_fee` may specify a different `currency`.
- **IDs:** Provider and tariff IDs are unique within a country. Multi-country operators share the same provider ID (e.g. `ionity`, `tesla`, `atlante`).
- **Scope & eligibility:** `scope` is `own_network` or `roaming` (automaker tariffs). `eligibility` (`energy_contract`, `membership`, `vehicle`) states who may use a tariff; if omitted, anyone can.
- **Matching rules:** Any omitted restriction (`current`, `power_kw`, `network`, `location`, `time`) applies unconditionally. `power_kw` uses exclusive `over`/`below` and inclusive `at_least`/`up_to`. `time.to` is exclusive and `from > to` crosses midnight.
- **Precision:** `exact` is a fixed price, `from` is a starting price, and `range` lies between `price` and `price_max` depending on station or demand. An empty `energy` list means the kWh price is not publicly known (not free).
- **Fees:** `session_fee` is charged per session on top of energy. `blocking_fee.rules` specifies `per_minute`, `after_minutes` (from session start, or from end of charging when `after_charging` is `true`), optional `time`/`session_start` windows, and `max` (`null` = uncapped).
- **History & sources:** A non-null `valid_until` on the last version means the tariff was discontinued. `valid_from_basis: "observed"` marks when a price was first seen rather than a published effective date. `source.method` is `scraped`, `third_party`, `reviewed`, or `manual`, with `source.url` pointing to the reference page.

## Sources & coverage

Per-country sources, limits, and known gaps are documented in `docs/<country>.md`.

Tariffs come from four types of sources:

- **`scraped`:** Read directly from the operator's website.
- **`third_party`:** Read automatically from public open-data registers (e.g. Fintraffic, EIPA, Via Lietuva) or automobile clubs and comparisons.
- **`reviewed`:** Verified from official operator images or PDFs, with automated checks that flag when the underlying file changes.
- **`manual`:** Hand-maintained entries for networks that block automated access, disallow scraping, or publish prices only in an app.

## Running locally

Requires Node.js 24.5 or later:

```sh
npm ci
npm run update           # update all countries
npm run update -- at ch  # update selected countries
npm test                 # run tests and validate datasets
npm run typecheck
```

When a live source fails or reports an implausible amount, the last known price is kept and the provider is flagged in `data/status.json`.

---

No guarantee of accuracy. The price shown in the app or at the station is authoritative.
