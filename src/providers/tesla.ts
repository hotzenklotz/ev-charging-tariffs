import { z } from "zod";
import manualJson from "../../manual/tesla.json" with { type: "json" };
import { ParsedTariff } from "../schema.ts";
import { addDays, NeedsReview, type Provider } from "../util.ts";

const manual = z.strictObject({
  verified_on: z.string(),
  review_after_days: z.int().positive(),
  tariffs: z.array(ParsedTariff),
}).parse(manualJson);

/** tesla.com rejects automated requests (403), so this is maintained by hand, with a reminder once it gets old. */
export const tesla: Provider = {
  id: "tesla", name: "Tesla Supercharger", url: "https://www.tesla.com/de_de/supercharger",
  load: async (_fetchText, today) => {
    if (today > addDays(manual.verified_on, manual.review_after_days))
      throw new NeedsReview(`Tesla: data last verified on ${manual.verified_on}, please update manual/tesla.json`);
    return manual.tariffs;
  },
};
