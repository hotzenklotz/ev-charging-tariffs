import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeTariff } from "../src/merge.ts";
import type { ParsedTariff, Tariff } from "../src/schema.ts";
import { NeedsReview } from "../src/util.ts";

const parsed = (...versions: [string | null, number][]): ParsedTariff => ({
  id: "x", provider: "x", name: "X", kind: "adhoc",
  versions: versions.map(([valid_from, price]) => ({
    valid_from, base_fee: null, energy: [{ price, precision: "exact" }],
    blocking_fee: { status: "none" }, source: { url: "https://example.com", method: "scraped" },
  })),
});
const history = (t: Tariff) => t.versions.map((v) => [v.valid_from, v.valid_until, v.energy[0]!.price]);

test("announced price takes over seamlessly on its effective date", () => {
  const announced = parsed([null, 0.5], ["2027-01-01", 0.4]);
  const expected = [["2026-12-30", "2026-12-31", 0.5], ["2027-01-01", null, 0.4]];
  let t = mergeTariff(undefined, announced, "2026-12-30");
  assert.deepEqual(history(t), expected);
  t = mergeTariff(t, announced, "2027-01-01"); // page still shows both tables
  assert.deepEqual(history(t), expected);
  t = mergeTariff(t, parsed([null, 0.4]), "2027-01-05"); // old table removed
  assert.deepEqual(history(t), expected);
});

test("undated change applies from observation, same-day correction replaces it", () => {
  let t = mergeTariff(undefined, parsed([null, 0.5]), "2026-01-01");
  t = mergeTariff(t, parsed([null, 0.6]), "2026-02-01");
  t = mergeTariff(t, parsed([null, 0.55]), "2026-02-01");
  assert.deepEqual(history(t), [["2026-01-01", "2026-01-31", 0.5], ["2026-02-01", null, 0.55]]);
});

test("withdrawn announcement disappears", () => {
  const t = mergeTariff(undefined, parsed([null, 0.5], ["2027-01-01", 0.4]), "2026-12-30");
  assert.deepEqual(history(mergeTariff(t, parsed([null, 0.5]), "2026-12-31")), [["2026-12-30", null, 0.5]]);
});

test("persistently contradictory page needs review", () => {
  assert.throws(() => mergeTariff(undefined, parsed([null, 0.5], ["2027-01-01", 0.4]), "2027-02-01"), NeedsReview);
});
