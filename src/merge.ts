import { isDeepStrictEqual } from "node:util";
import { Terms, type ParsedTariff, type Tariff, type Version } from "./schema.ts";
import { addDays, NeedsReview } from "./util.ts";

const termsOf = (v: Terms): Terms => {
  const { base_fee, session_fee, energy, blocking_fee, source, notes } = v;
  return {
    base_fee, energy, blocking_fee, source,
    ...(session_fee === undefined ? {} : { session_fee }),
    ...(notes === undefined ? {} : { notes }),
  };
};
const sameTerms = (a: Terms, b: Terms) => isDeepStrictEqual(termsOf(a), termsOf(b));

/** Merges freshly read prices into the history. Past versions are kept. */
export function mergeTariff(old: Tariff | undefined, parsed: ParsedTariff, today: string): Tariff {
  const { versions: incoming, ...meta } = parsed;
  const byDate = [...incoming].sort((a, b) => (a.valid_from ?? "").localeCompare(b.valid_from ?? ""));
  const started = byDate.filter((v) => (v.valid_from ?? "") <= today);
  const current = started.at(-1);
  if (!current) throw new Error(`${parsed.id}: no currently valid price`);

  // Around the effective date, pages often still show both old and new price. If that persists, it is unclear which one applies.
  const undated = started.find((v) => v.valid_from === null);
  if (undated && current.valid_from && !sameTerms(undated, current) && today > addDays(current.valid_from, 14))
    throw new NeedsReview(`${parsed.id}: page still shows two different prices after ${current.valid_from}`);

  const versions: Version[] = (old?.versions ?? []).filter((v) => v.valid_from <= today);
  const active = versions.at(-1);
  if (!active || !sameTerms(active, current)) {
    const published = current.valid_from !== null && (!active || current.valid_from > active.valid_from);
    const valid_from = published ? current.valid_from! : today;
    if (active?.valid_from === valid_from) versions.pop(); // correction on the same day
    versions.push({ ...termsOf(current), valid_from, valid_from_basis: published ? "published" : "observed", valid_until: null });
  }
  for (const v of byDate.slice(started.length))
    versions.push({ ...termsOf(v), valid_from: v.valid_from!, valid_from_basis: "published", valid_until: null });

  return {
    ...meta,
    versions: versions.map((v, i) => {
      const next = versions[i + 1];
      return { ...v, valid_until: next ? addDays(next.valid_from, -1) : null };
    }),
  };
}
