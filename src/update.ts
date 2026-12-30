import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { mergeTariff } from "./merge.ts";
import { aral } from "./providers/aral.ts";
import { enbw } from "./providers/enbw.ts";
import { ewe } from "./providers/ewe.ts";
import { ionity } from "./providers/ionity.ts";
import { tesla } from "./providers/tesla.ts";
import { Dataset, ParsedTariff, Status, type Tariff } from "./schema.ts";
import { berlinDate, fetchText, NeedsReview } from "./util.ts";

const providers = [enbw, tesla, ionity, aral, ewe];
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
const previous = await readJson("tariffs.json", Dataset);
const previousStatus = await readJson("status.json", Status);

const results = await Promise.all(providers.map(async (p) => {
  const old = previous?.tariffs.filter((t) => t.provider === p.id) ?? [];
  try {
    const parsed = z.array(ParsedTariff).parse(await p.load(fetchText, today));
    const tariffs = parsed.map((t) => mergeTariff(old.find((o) => o.id === t.id), t, today));
    return { p, tariffs, status: { status: "ok" as const, last_success: today } };
  } catch (err) {
    // A broken provider must not block the others: its last known state is kept.
    return {
      p, tariffs: old satisfies Tariff[],
      status: {
        status: err instanceof NeedsReview ? "needs_review" as const : "error" as const,
        last_success: previousStatus?.providers[p.id]?.last_success ?? null,
        message: err instanceof Error ? err.message : String(err),
      },
    };
  }
}));

const dataset = Dataset.parse({
  schema_version: 1, country: "DE", currency: "EUR", vat_included: true, timezone: "Europe/Berlin", scope: "own_network",
  providers: providers.map(({ id, name, url }) => ({ id, name, url })),
  tariffs: results.flatMap((r) => r.tariffs),
});
const status = Status.parse({ checked_on: today, providers: Object.fromEntries(results.map((r) => [r.p.id, r.status])) });

await writeJson("tariffs.json", dataset);
await writeJson("status.json", status);
await writeJson("schema.json", z.toJSONSchema(Dataset));

for (const { p, tariffs, status } of results)
  console.log(`${status.status.padEnd(12)} ${p.name}: ${tariffs.length} tariffs${"message" in status ? ` | ${status.message}` : ""}`);
