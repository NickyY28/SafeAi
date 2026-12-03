import { Card, CardContent, CardHeader } from "./ui/card";
import { millis, percent, shortDay } from "./usage-format";
import type { UsageResponse } from "./usage-types";

const warningLabels: Record<string, string> = {
  duplicatesRemoved: "Duplicate rows removed", imputedLatency: "Latency values imputed",
  missingLatency: "Latency values still missing", inferredIdentity: "Service identities inferred",
  negativeCost: "Negative costs excluded from totals", flaggedCost: "Flagged costs excluded from totals",
  invalidCoverage: "Service-day coverage check failed",
};

export function UsageAlerts({ data }: { data: UsageResponse }) {
  const { windows, comparisons } = data.degradation;
  const alerts = comparisons.filter(item => item.errorRateIncreased || item.latencyIncreased)
    .sort((a, b) => Number(b.errorRateIncreased && b.latencyIncreased)
      - Number(a.errorRateIncreased && a.latencyIncreased));
  return (
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Degradation alerts</h2>
          {windows && <p className="mt-1 text-xs text-slate-600">
            {shortDay(windows.latest.startDate)}–{shortDay(windows.latest.endDate)} compared with {shortDay(windows.previous.startDate)}–{shortDay(windows.previous.endDate)}
          </p>}
        </CardHeader>
        <CardContent className="pt-3">
          {alerts.length ? (
            <ul className="divide-y divide-slate-100">
              {alerts.map(alert => (
                <li key={alert.service} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-sm">
                  <strong className="font-semibold">{alert.service}</strong>
                  {alert.errorRateIncreased && <span className="text-red-800">
                    Error rate {percent(alert.previous.errorRatePct)} → {percent(alert.latest.errorRatePct)}
                  </span>}
                  {alert.latencyIncreased && <span className="text-amber-800">
                    Mean p95 {millis(alert.previous.meanP95Ms)} → {millis(alert.latest.meanP95Ms)}
                  </span>}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">No increases detected in comparable metrics.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><h2 className="font-semibold">Data quality</h2></CardHeader>
        <CardContent className="pt-3">
          {data.dataQualityWarnings.length ? (
            <ul className="space-y-2 text-sm text-slate-700">
              {data.dataQualityWarnings.map(({ code, count }) => (
                <li key={code} className="flex gap-2">
                  <span className="min-w-5 font-semibold text-amber-800">{count}</span>
                  {warningLabels[code] ?? code}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">No data quality warnings.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
