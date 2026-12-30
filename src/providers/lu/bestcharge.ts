import type { ParsedTariff } from "../../schema.ts";
import { germanDate, NeedsReview, pageText, parseAmount, type Provider } from "../../util.ts";

const sitemapUrl = "https://petro-center.lu/post-sitemap1.xml";

/** Prices are only announced in an article. A second one on the same subject probably replaces it. */
export function tariffArticle(sitemap: string): string {
  const articles = new Set(
    [...sitemap.matchAll(/<loc>(https:\/\/petro-center\.lu\/de\/[^<]*)<\/loc>/g)].map((m) => m[1]!)
      .filter((url) => /(bestcharge|lade).*(tarif|preis)|(tarif|preis).*(bestcharge|lade)/.test(url)),
  );
  if (articles.size !== 1) throw new NeedsReview(`Bestcharge: ${articles.size} articles about prices instead of one`);
  return [...articles][0]!;
}

export function parseBestcharge(html: string, url: string): ParsedTariff[] {
  const m = pageText(html).match(
    /Ab dem (\d+\. \p{L}+ \d{4}) beträgt unser Ladetarif (\d+,\d+ €\/kWh) inkl\. MwSt\. an allen unseren Ladestationen ab (\d+) kW\. Der Tarif ist derselbe, unabhängig davon, ob Sie mit Kreditkarte oder über ein BESTCHARGE-Konto bezahlen\./u,
  );
  if (!m) throw new Error("Bestcharge: price not found");
  const versions: ParsedTariff["versions"] = [{
    valid_from: germanDate(m[1]!),
    base_fee: null,
    energy: [{ price: parseAmount(m[2]!), precision: "exact", current: "DC", power_kw: { at_least: Number(m[3]) } }],
    blocking_fee: { status: "unknown" },
    source: { url, method: "scraped" },
    notes: "Partner sites of the network may have other prices.",
  }];
  return [
    { id: "bestcharge-account", provider: "bestcharge", name: "BESTCHARGE-Konto", kind: "registered", versions },
    { id: "bestcharge-adhoc", provider: "bestcharge", name: "Kreditkarte", kind: "adhoc", versions },
  ];
}

export const bestcharge: Provider = {
  id: "bestcharge", name: "Bestcharge (Petro-Center)", url: "https://petro-center.lu/de/e-mobility/",
  load: async (fetchText) => {
    const url = tariffArticle(await fetchText(sitemapUrl));
    return parseBestcharge(await fetchText(url), url);
  },
};
