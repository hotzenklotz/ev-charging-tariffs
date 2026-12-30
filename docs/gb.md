# United Kingdom

## Sources

| Provider | Page | Method |
|---|---|---|
| Shell Recharge | [Pricing](https://www.shell.co.uk/electric-vehicle-charging/shell-recharge-pricing.html) | Data file behind the page and its price tables (CSV) |
| Shell Recharge On-Street (ubitricity) | the same, compared with [ubitricity](https://ubitricity.com/en/driver/pricing/), which also states the idle fee | CSV and HTML |
| InstaVolt | [Pricing terms](https://instavolt.co.uk/pricing-terms-and-conditions/) | HTML |
| MFG EV Power | [EV Power](https://www.motorfuelgroup.com/ev-power/) | HTML |
| bp pulse | [Motability Scheme](https://www.motability.co.uk/whats-available/electric-cars/charging/bp-pulse) | Third party, HTML |
| Gridserve | [Pricing](https://www.gridserve.com/pricing-2/), [membership terms](https://www.gridserve.com/legal-area/charging-membership-terms-and-conditions/) | HTML |
| Osprey | [Pricing and payment](https://www.ospreycharging.co.uk/pricing-and-payment) | HTML |
| Believ | [Pricing](https://www.believ.com/drivers/pricing/) | HTML |
| Be.EV | [Pricing](https://be-ev.co.uk/charging/pricing/) | HTML |
| char.gy | [Pricing](https://char.gy/pricing) | HTML |
| Lidl | [Electric vehicle charging](https://www.lidl.co.uk/c/electric-vehicle-charging/s10049808) | HTML |
| Smart Charge (Sainsbury's) | [Smart Charge](https://smartcharge.co.uk/) | HTML |
| evyve | [Pricing](https://evyve.co.uk/pricing/), overstay charges from the [terms](https://evyve.co.uk/terms-and-conditions/) | HTML |
| Arnold Clark Charge | [Charge](https://www.arnoldclark.com/charge), [subscription](https://www.arnoldclark.com/charge/subscription) | HTML |
| Allego, Fastned, IONITY | see `src/operators` | HTML |

- Only Osprey and Shell state on the page that prices include VAT. The others list them as the price drivers pay, none says "excl. VAT".
- bp pulse: its own website rejects bots (403). The page of the Motability Scheme shows no date, but the data embedded in it states when each
  price was last edited (2026-08-13). After 180 days without an edit the status becomes `needs_review`. The subscriber price (52p, 63p to 74p)
  is left out because the page does not state the monthly fee.
- MFG: the FAQ of the page states 59p in the app and 79p otherwise. The same page also says that tariffs "range from 69p to 79p", which seems outdated:
  the press reported in October 2026 that the reduced app price continues.
- Gridserve Plus is calculated from the contactless price and the stated discount of 25%.
- Smart Charge only states maximum prices, they are stored as exact ones with a note.
- Believ states typical prices. The lower night price only applies in some areas, so the night is a range.
- Be.EV: the passes Go (£49 with 120 kWh) and Go Further (£89 with 250 kWh) are left out because the schema has no included energy.
- Prices of Osprey, char.gy, Believ and ubitricity differ at some locations.

## Missing

- **Tesla:** website rejects bots (403). Prices differ per location and time, the press only gives rough ranges.
- **Connected Kerb:** contradicts itself. One page states typical rates of 44p and 54p, another "from 49p" and "from 59p" for a new kind of smart
  charging that is still being rolled out.
- **Pod (Pod Point) and Tesco:** the old price article redirects to the news overview, no prices on the pages checked. tesco.com rejects bots (403).
- **ChargePlace Scotland:** the owner of the charge point sets the price, and the network is being wound up.
- **Applegreen:** only says that the app is cheaper, without amounts.
- **RAW Charging, Mer, Blink:** no prices on the pages checked.
- **GeniePoint, EVPoint (EG), Source London:** no working website found. geniepoint.com and evpoint.com are parked domains.
- **Asda:** website rejects bots (403).
- **Morrisons, Waitrose, Aldi:** included under MFG (Morrisons) and Shell Recharge (Waitrose, Aldi), which run the chargers.
- **Third-party sources not used:** Zapmap forbids "web scraping or the use of any bot" in its terms of use. What Car? rejects bots (403).
  Which? and Auto Express only list ranges and were last updated in September and April 2026.
