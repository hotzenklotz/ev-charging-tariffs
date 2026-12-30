# Ireland

Only the Republic of Ireland. Prices for Northern Ireland belong to the United Kingdom.

## Sources

| Provider | Page | Method |
|---|---|---|
| ESB ecars | [Price plans](https://esb.ie/what-we-do/ecars/price-plans): table in the "Pricing Terms (Ireland)", compared with the plans at the top | HTML |
| EZO (formerly EasyGo) | [Subscriptions](https://ezo.ie/for-drivers/subscriptions/) | HTML |
| Lidl | [Electric vehicle charging points](https://www.lidl.ie/c/electric-vehicle-charging-points/s10020571) | HTML |
| IONITY | See `src/operators/ionity.ts` | HTML |
| Weev | [Our tariffs](https://weev.ie/our-network/driver-resources/our-tariffs), membership fee and conditions of the night rate from the [promotions](https://weev.ie/promotions) | HTML |
| Source (SSE and TotalEnergies) | [Pricing and subscriptions](https://source-ev.com/ev-drivers/pricing-subscriptions) | Data embedded in the page |
| Brite | [Pricing](https://brite.ie/pricing) | HTML |

## Remarks

- ESB, EZO and Brite state that prices include VAT, Weev does so in its terms. Lidl and Source do not mention VAT on the page. Both address
  private drivers, so the prices are taken as they are.
- ESB: an older version of the terms further down the page still mentions a flat overstay fee of €8. The price plan terms valid from
  2 November 2026 and the plans state €0.50 per minute, which is used.
- EZO says that costs vary by location and that connection, access and overstay fees may be added, without amounts. "PAYG" is its standard rate.
- Weev: the night rate (€0.50) is only available in the app and at participating locations, so the night is a range up to the day price.
  It is described as a promotion, but is part of the regular price table. The longer free time at night is assigned to sessions that start at night.
  A connection charge of €0.30 is commented out in the page and only mentioned in the terms of a taxi promotion. The parser fails if it becomes visible.
- Source has two locations in Ireland (Ashbourne and Mullingar). The page shows British prices until "Ireland" is selected, the Irish ones are in its data.
  The off-peak hours are only visible next to the British prices, the FAQ states them for all. The AC price is only given in pence and left out.
  An old [help page of SSE](https://www.sseenergysolutions.co.uk/ev-charging-hubs-customer-service) still states 65c.
- Brite is small (Galway only), but states one price for all its sites. The member price is the result of a monthly refund.

## Missing

- **Tesla:** website rejects bots (403), prices differ per location and time.
- **Circle K:** no prices on the website.
- **Applegreen Electric (now Applegreen Fast Charge):** only says that the app is cheaper and that prices vary by location, without amounts.
  The terms state an overstay fee of €0.50 per minute after 45 minutes at some locations.
- **ePower:** only states the discount of its subscription eVeryday (€4.79 per month, 5c per kWh for AC and 8c for DC), not the prices
  it is deducted from. The price list is only in the app.
- **Maxol:** no prices on the website.
- **Eleport:** no prices on the pages checked.
- **Tesco, SuperValu:** websites reject bots (403).
- **Fastned, Electra, Allego:** Ireland is not on their shared price pages.
- **Third-party sources not used:** the terms of odo.ie forbid to "scrape, crawl or harvest data from the Service in bulk" and to provide it to third
  parties. Irish Times and Irish Examiner only have single articles, which contradict each other because of the price increases in 2026.
