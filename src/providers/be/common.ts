import type { ParsedTariff } from "../../schema.ts";
import type { Provider } from "../../util.ts";

export { find } from "../../util.ts";

type Terms = Omit<ParsedTariff["versions"][number], "source" | "valid_from">;

export const tariff = (meta: Pick<ParsedTariff, "id" | "provider" | "name" | "kind">, url: string, terms: Terms): ParsedTariff => ({
  ...meta, versions: [{ ...terms, valid_from: null, source: { url, method: "scraped" } }],
});

/** A provider with a single page in Dutch. */
export const simple = (id: string, name: string, url: string, parse: (html: string) => ParsedTariff[], dataUrl = url): Provider => ({
  id, name, url, load: async (fetchText) => parse(await fetchText(dataUrl, "nl")),
});
