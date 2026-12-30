import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { COUNTRIES, countryCodes, type Country } from "./country.ts";
import { endTariff, mergeTariff } from "./merge.ts";
import { providers } from "./providers/index.ts";
import { assertPlausible, Dataset, ParsedTariff, Status } from "./schema.ts";
import { berlinDate, fetchText, NeedsReview, type FetchText } from "./util.ts";

const file = (name: string) => new URL(`../data/${name}`, import.meta.url);

async function readJson<T>(name: string, schema: z.ZodType<T>): Promise<T | undefined> {
  let raw: string;
  try {
    raw = await readFile(file(name), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw err;
  }
  return schema.parse(JSON.parse(raw));
}
const writeJson = (name: string, value: unknown) => writeFile(file(name), JSON.stringify(value, null, 2) + "\n");

const today = berlinDate(new Date());

// Several providers rely on the same page, also across countries.
const pages = new Map<string, Promise<string>>();
const fetchOnce: FetchText = (url, language) => {
  const key = `${language} ${url}`;
  return pages.get(key) ?? pages.set(key, fetchText(url, language)).get(key)!;
};

async function update(country: Country, previousStatus: Status[Country]): Promise<Status[Country]> {
  const { currency, timezone } = COUNTRIES[country];
  const previous = await readJson(`${country}.json`, Dataset);

  const results = await Promise.all(providers[country].map(async (p) => {
    const old = previous?.tariffs.filter((t) => t.provider === p.id) ?? [];
    try {
      const parsed = z.array(ParsedTariff).parse(await p.load(fetchOnce, today));
      for (const t of parsed) assertPlausible(t, currency);
      const tariffs = parsed.map((t) => mergeTariff(old.find((o) => o.id === t.id), t, today));
      for (const o of old) {
        const ended = parsed.some((t) => t.id === o.id) ? undefined : endTariff(o, today);
        if (ended) tariffs.push(ended);
      }
      return { p, tariffs, status: { status: "ok" as const, last_success: today } };
    } catch (err) {
      // A broken provider must not block the others: its last known state is kept.
      return {
        p, tariffs: old,
        status: {
          status: err instanceof NeedsReview ? "needs_review" as const : "error" as const,
          last_success: previousStatus?.providers[p.id]?.last_success ?? null,
          message: err instanceof Error ? err.message : String(err),
        },
      };
    }
  }));

  await writeJson(`${country}.json`, Dataset.parse({
    schema_version: 1, country: country.toUpperCase(), currency, vat_included: true, timezone,
    providers: providers[country].map(({ id, name, url }) => ({ id, name, url })),
    tariffs: results.flatMap((r) => r.tariffs),
  }));
  for (const { p, tariffs, status } of results)
    console.log(`${country} ${status.status.padEnd(12)} ${p.name}: ${tariffs.length} tariffs${"message" in status ? ` | ${status.message}` : ""}`);
  return { checked_on: today, providers: Object.fromEntries(results.map((r) => [r.p.id, r.status])) };
}

// Country codes as arguments restrict the update, e.g. `npm run update -- at ch`.
const selected = process.argv.length > 2 ? z.array(z.enum(countryCodes)).parse(process.argv.slice(2)) : countryCodes;
const status = await readJson("status.json", Status) ?? {};
// Countries without providers get no file.
for (const country of selected) if (providers[country].length) status[country] = await update(country, status[country]);

await writeJson("status.json", Status.parse(status));
await writeJson("schema.json", z.toJSONSchema(Dataset));
