import * as cheerio from "cheerio";
import { z } from "zod";
import megatelJson from "./manual/megatel.json" with { type: "json" };
import moonchargeJson from "./manual/mooncharge.json" with { type: "json" };
import { ParsedTariff } from "../../schema.ts";
import { NeedsReview, type Provider } from "../../util.ts";

const ReviewedPdf = z.strictObject({
  pdf_url: z.url(),
  tariffs: z.array(ParsedTariff).min(1),
});
export type ReviewedPdf = z.infer<typeof ReviewedPdf>;

/**
 * MOONcharge and MegaTel publish their price lists only as versioned/dated PDFs linked from their web pages.
 * A human reviewed each PDF; on every run we check that the page still links to the exact same PDF URL.
 */
function parseReviewedPdf(
  html: string, pageUrl: string, pattern: RegExp, label: string, manualFile: string, reviewed: ReviewedPdf,
): ParsedTariff[] {
  const $ = cheerio.load(html);
  const links = [...new Set(
    $("a[href]").map((_, el) => $(el).attr("href")).get()
      .filter((href) => pattern.test(href))
      .map((href) => new URL(href, pageUrl).href),
  )];
  if (links.length !== 1) throw new Error(`${label}: price list PDF link not found unambiguously (${links.length})`);
  const [found] = links;
  if (found !== reviewed.pdf_url)
    throw new NeedsReview(`${label}: new price list PDF, please review and update ${manualFile}: ${found}`);
  return reviewed.tariffs;
}

const moonUrl = "https://www.moon-energija.si/podjetja/produkti/moon-charge";
const megatelUrl = "https://www.megatel.si/ceniki";

export const parseMooncharge = (html: string, reviewed: ReviewedPdf = ReviewedPdf.parse(moonchargeJson)) =>
  parseReviewedPdf(html, moonUrl, /Cenik-polnjenja-MOON-charge.*\.pdf$/i, "MOONcharge", "src/providers/si/manual/mooncharge.json", reviewed);

export const parseMegatel = (html: string, reviewed: ReviewedPdf = ReviewedPdf.parse(megatelJson)) =>
  parseReviewedPdf(html, megatelUrl, /CENIK ZA eMobilnost.*\.pdf$/i, "MegaTel", "src/providers/si/manual/megatel.json", reviewed);

export const mooncharge: Provider = {
  id: "mooncharge", name: "MOONcharge", url: moonUrl,
  load: async (fetchText) => parseMooncharge(await fetchText(moonUrl, "sl")),
};

export const megatel: Provider = {
  id: "megatel", name: "MegaTel (Mega Mobility)", url: megatelUrl,
  load: async (fetchText) => parseMegatel(await fetchText(megatelUrl, "sl")),
};
