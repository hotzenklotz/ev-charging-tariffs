import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEac } from "../src/providers/cy/eac.ts";

// Page excerpt from 2026-12-30
const html = readFileSync(new URL("./fixtures/cy/eac.html", import.meta.url), "utf8");

test("EAC: same prices with and without an account", () => {
  const t = parseEac(html);
  assert.deepEqual(t.map((x) => [x.id, x.kind]), [["eac-registered", "registered"], ["eac-adhoc", "adhoc"]]);
  for (const { versions } of t) {
    assert.deepEqual(versions[0]!.energy, [
      { price: 0.42, precision: "exact", current: "AC", power_kw: { up_to: 22 } },
      { price: 0.45, precision: "exact", current: "DC" },
    ]);
    assert.match(versions[0]!.notes!, /since November 2022/);
  }
});

test("EAC: fails when the page changes", () => {
  const change = (from: string, to: string) => {
    assert.ok(html.includes(from), from);
    return () => parseEac(html.replaceAll(from, to));
  };
  assert.throws(change("including VAT", "excluding VAT"), /VAT/);
  assert.throws(change("Customers with no enrolment", "Customers"), /enrolment/);
  assert.throws(change("120kW DC", "43kW AC"), /power/);
  assert.throws(change("November 2022 -", "November 2022 - December 2026"), /open period/);
  assert.throws(change("</tbody>", "<tr><td>January 2027 -</td><td>0,40</td><td>0,50</td></tr></tbody>"), /one period/);
  assert.throws(change("Fast Charging €/kWh", "Fast Charging €/min"), /Fast Charging/);
  assert.throws(change(">0,45<", ">from 0,45<"), /amount/);
});
