import { z } from "zod";
import { isoDate, ParsedTariff } from "../schema.ts";
import { addDays, NeedsReview, type Provider } from "../util.ts";

const Manual = z.strictObject({
  id: z.string(),
  name: z.string(),
  url: z.url(),
  /** Why this provider cannot be scraped */
  reason: z.string(),
  verified_on: isoDate,
  review_after_days: z.int().positive(),
  tariffs: z.array(ParsedTariff),
});

/** Provider maintained by hand in manual/<id>.json, with a reminder once the data gets old. */
export function manualProvider(json: unknown): Provider {
  const m = Manual.parse(json);
  return {
    id: m.id, name: m.name, url: m.url,
    load: async (_fetchText, today) => {
      if (today > addDays(m.verified_on, m.review_after_days))
        throw new NeedsReview(`${m.name}: data last verified on ${m.verified_on}, please update manual/${m.id}.json`);
      return m.tariffs;
    },
  };
}
