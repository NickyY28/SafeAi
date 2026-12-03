import assert from "node:assert/strict";
import { test } from "vitest";
import { aggregate, analyzeUsage, detectDegradation, type UsageRow } from "../lib/analytics";
import { parseFilters } from "../lib/usage-filters";

function row(date: string, fields: Partial<UsageRow> = {}): UsageRow {
  return { date, service: "example", requests: 100, errors: 5,
    cost_usd: 10, p95_ms: 100, ...fields };
}

test("aggregates weighted error rate, valid cost and mean daily p95", () => {
  const rows = [
    row("2026-10-02", { requests: 900, errors: 9, cost_usd: 0.23, p95_ms: 200 }),
    row("2026-10-01", { cost_usd: -50 }),
    row("2026-10-01", { service: "other", requests: 0, errors: 0,
      cost_usd: 5, cost_flag: "unverified", p95_ms: null }),
    row("2026-10-02", { service: "other", requests: 0, errors: 0, cost_usd: 0.1,
      p95_ms: null }),
  ];
  const report = analyzeUsage(rows, {});
  assert.deepEqual(report.totals, {
    totalRequests: 1000, totalErrors: 14, errorRatePct: 14 / 1000 * 100,
    validCostUsd: 0.33, meanP95Ms: 150, latencySamples: 2,
  });
  assert.deepEqual(report.daily.map(day => day.date), ["2026-10-01", "2026-10-02"]);
  assert.equal(report.services[1].errorRatePct, null);
  assert.equal(report.services[1].meanP95Ms, null);
  assert.equal(analyzeUsage(rows, { service: "example", startDate: "2026-10-02",
    endDate: "2026-10-02" }).totals.totalRequests, 900);
  const empty = analyzeUsage(rows, { service: "unknown" });
  assert.equal(empty.empty, true);
  assert.deepEqual(empty.totals, aggregate([]));
  assert.equal(empty.totals.errorRatePct, null);
});

test("uses inclusive seven-day windows anchored to the latest date across services", () => {
  const rows = [
    row("2026-10-17", { errors: 99, p95_ms: 999 }),
    row("2026-10-18", { requests: 900, errors: 0, p95_ms: 80 }),
    row("2026-10-24", { errors: 40, p95_ms: 120 }),
    row("2026-10-25", { errors: 5, p95_ms: 110 }),
    row("2026-10-29", { errors: 5, p95_ms: 130 }),
    row("2026-10-31", { service: "other" }),
  ];
  const result = analyzeUsage(rows, { service: "example", endDate: "2026-10-24" });
  assert.deepEqual(result.degradation.windows, {
    previous: { startDate: "2026-10-18", endDate: "2026-10-24" },
    latest: { startDate: "2026-10-25", endDate: "2026-10-31" },
  });
  const [comparison] = result.degradation.comparisons;
  assert.equal(comparison.previous.errorRatePct, 4);
  assert.equal(comparison.latest.errorRatePct, 5);
  assert.equal(comparison.errorRateIncreased, true);
  assert.equal(comparison.latencyIncreased, true);
  assert.equal(comparison.latest.daysWithData, 2);
});

test("does not use imputed p95 in either degradation window", () => {
  const result = detectDegradation([
    row("2026-10-24", { p95_ms: 0, p95_imputed: true, errors: 0 }),
    row("2026-10-25", { p95_ms: 100, errors: 5 }),
    row("2026-10-31", { p95_ms: 999, p95_imputed: true, errors: 5 }),
    row("2026-10-24", { service: "second", p95_ms: 200, requests: 0, errors: 0 }),
    row("2026-10-31", { service: "second", p95_ms: 999, p95_imputed: true }),
  ]);
  const [first, second] = result.comparisons;
  assert.equal(first.previous.meanP95Ms, null);
  assert.equal(first.latest.meanP95Ms, 100);
  assert.equal(first.latencyIncreased, false);
  assert.equal(first.errorRateIncreased, true);
  assert.equal(second.latest.meanP95Ms, null);
  assert.equal(second.latencyIncreased, false);
  assert.equal(second.errorRateIncreased, false);
  assert.deepEqual(detectDegradation([]), { windows: null, comparisons: [] });
});

test("checks calendar dates, order and unsupported or repeated filters", () => {
  for (const query of ["startDate=2026-02-30", "endDate=", "service=+",
    "startDate=2026-10-03&endDate=2026-10-01", "service=a&service=b", "region=x"]) {
    assert.equal(typeof parseFilters(new URLSearchParams(query)), "string");
  }
  assert.equal(
    (parseFilters(new URLSearchParams("service=+EXAMPLE+")) as { service: string }).service,
    "example",
  );
});

