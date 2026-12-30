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
/** Compares prices only: a new note or source is not a price change. */
const samePrices = (a: Terms, b: Terms) => {
  const prices = ({ base_fee, session_fee, energy, blocking_fee }: Terms) => [base_fee, session_fee, energy, blocking_fee];
  return isDeepStrictEqual(prices(a), prices(b));
};

/** Merges freshly read prices into the history. Past versions are kept. */
export function mergeTariff(old: Tariff | undefined, parsed: ParsedTariff, today: string): Tariff {
  const { versions: incoming, ...meta } = parsed;
  const byDate = [...incoming].sort((a, b) => (a.valid_from ?? "").localeCompare(b.valid_from ?? ""));
  // Otherwise e.g. an announced price whose date was not recognised would silently count as the current one.
  if (new Set(incoming.map((v) => v.valid_from)).size !== incoming.length)
    throw new NeedsReview(`${parsed.id}: several prices with the same or no effective date`);
  const started = byDate.filter((v) => (v.valid_from ?? "") <= today);
  const current = started.at(-1);
  if (!current) throw new Error(`${parsed.id}: no currently valid price`);

  // Around the effective date, pages often still show both old and new price. If that persists, it is unclear which one applies.
  const undated = started.find((v) => v.valid_from === null);
  if (undated && current.valid_from && !samePrices(undated, current) && today > addDays(current.valid_from, 14))
    throw new NeedsReview(`${parsed.id}: page still shows two different prices after ${current.valid_from}`);

  const versions: Version[] = (old?.versions ?? []).filter((v) => v.valid_from <= today);
  // Only a discontinued tariff has an end date on its last version.
  const discontinued = old?.versions.at(-1)?.valid_until ?? null;
  const active = versions.at(-1);
  // Their end is final. Recomputing it would close the gap of a tariff that was discontinued and returned.
  const finished = discontinued ? versions.length : versions.length - 1;
  if (active && !discontinued && samePrices(active, current)) {
    const { valid_from, valid_from_basis } = active;
    versions[versions.length - 1] = { ...termsOf(current), valid_from, valid_from_basis, valid_until: null };
  } else {
    // The same published date means that the price for that date was corrected.
    const published = current.valid_from !== null && (!active || current.valid_from >= active.valid_from)
      && (!discontinued || current.valid_from > discontinued);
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
      if (i < finished) return v;
      return { ...v, valid_until: next ? addDays(next.valid_from, -1) : null };
    }),
  };
}

/** Ends a tariff that its provider no longer lists. Undefined if it was never valid before today. */
export function endTariff(old: Tariff, today: string): Tariff | undefined {
  if (old.versions.at(-1)!.valid_until !== null) return old;
  const versions = old.versions.filter((v) => v.valid_from < today);
  const last = versions.pop();
  return last && { ...old, versions: [...versions, { ...last, valid_until: addDays(today, -1) }] };
}
