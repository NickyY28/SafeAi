import { readFile } from "node:fs/promises";
import { isDay, type UsageRow } from "./analytics";

interface UsageReport {
  records: UsageRow[];
  audit: { duplicates_removed: number; coverage: { valid: boolean } };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function nonnegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isUsageRow(value: unknown): value is UsageRow {
  return isObject(value) &&
    typeof value.date === "string" && isDay(value.date) &&
    typeof value.service === "string" && value.service.length > 0 &&
    nonnegativeInteger(value.requests) && nonnegativeInteger(value.errors) &&
    typeof value.cost_usd === "number" && Number.isFinite(value.cost_usd) &&
    (value.p95_ms == null || (typeof value.p95_ms === "number" &&
      Number.isFinite(value.p95_ms) && value.p95_ms >= 0)) &&
    (value.p95_imputed === undefined || typeof value.p95_imputed === "boolean") &&
    (value.service_identity_inferred === undefined ||
      typeof value.service_identity_inferred === "boolean") &&
    (value.cost_flag === undefined || typeof value.cost_flag === "string");
}

export async function loadUsageReport(): Promise<UsageReport> {
  const path = process.env.USAGE_REPORT_PATH ?? "service-usage-report.json";
  const report: unknown = JSON.parse(await readFile(/* turbopackIgnore: true */ path, "utf8"));
  if (!isObject(report) || !Array.isArray(report.records) || !report.records.every(isUsageRow) ||
      !isObject(report.audit) || !nonnegativeInteger(report.audit.duplicates_removed) ||
      !isObject(report.audit.coverage) || typeof report.audit.coverage.valid !== "boolean") {
    throw new Error("Invalid service usage report");
  }
  return {
    records: report.records,
    audit: {
      duplicates_removed: report.audit.duplicates_removed,
      coverage: { valid: report.audit.coverage.valid },
    },
  };
}

export function qualityWarnings({ records, audit }: UsageReport) {
  const counts = {
    duplicatesRemoved: audit.duplicates_removed,
    imputedLatency: records.filter(row => row.p95_imputed).length,
    missingLatency: records.filter(row => row.p95_ms == null).length,
    inferredIdentity: records.filter(row => row.service_identity_inferred).length,
    negativeCost: records.filter(row => row.cost_usd < 0).length,
    flaggedCost: records.filter(row => row.cost_flag && row.cost_usd >= 0).length,
    invalidCoverage: Number(!audit.coverage.valid),
  };
  return Object.entries(counts).filter(([, count]) => count > 0)
    .map(([code, count]) => ({ code, count }));
}

