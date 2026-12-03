import { Card, CardContent, CardHeader } from "./ui/card";
import { millis, percent, shortDay } from "./usage-format";
import type { UsageResponse } from "./usage-types";

const warningLabels: Record<string, string> = {
  duplicatesRemoved: "Duplicate rows removed", imputedLatency: "Latency values imputed",
  missingLatency: "Latency values still missing", inferredIdentity: "Service identities inferred",
  negativeCost: "Negative costs excluded from totals", flaggedCost: "Flagged costs excluded from totals",
  invalidCoverage: "Service-day coverage check failed",
};

export function UsageAlerts({ data, onReview }: {
  data: UsageResponse;
  onReview: (service: string, startDate: string, endDate: string) => void;
}) {
  const { windows, comparisons } = data.degradation;
  const ranked = comparisons.filter(item => item.errorRateIncreased || item.latencyIncreased)
    .map(alert => ({
      ...alert,
      errorIncrease: alert.errorRateIncreased
        ? (alert.latest.errorRatePct ?? 0) - (alert.previous.errorRatePct ?? 0) : 0,
      latencyIncrease: alert.latencyIncreased
        ? (alert.latest.meanP95Ms ?? 0) - (alert.previous.meanP95Ms ?? 0) : 0,
    }))
    .sort((a, b) => b.errorIncrease - a.errorIncrease || b.latencyIncrease - a.latencyIncrease);
  const [priority, ...others] = ranked;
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
          {priority && windows ? (
            <>
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{priority.service}</h3>
                  <button type="button" className="cursor-pointer rounded-md border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium text-amber-950 hover:bg-amber-100"
                    onClick={() => onReview(priority.service, windows.previous.startDate, windows.latest.endDate)}>
                    Inspect {priority.service}
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums">
                  {priority.errorRateIncreased && <p>
                    Error rate <strong>{percent(priority.previous.errorRatePct)} ? {percent(priority.latest.errorRatePct)}</strong>
                    {" "}<span className="text-amber-950">(+{priority.errorIncrease.toFixed(2)} pp)</span>
                  </p>}
                  {priority.latencyIncreased && <p>
                    Mean p95 <strong>{millis(priority.previous.meanP95Ms)} ? {millis(priority.latest.meanP95Ms)}</strong>
                    {" "}<span className="text-amber-950">(+{millis(priority.latencyIncrease)})</span>
                  </p>}
                </div>
              </div>
              {others.length > 0 && <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-slate-700">
                  {others.length} more {others.length === 1 ? "alert" : "alerts"}
                </summary>
                <ul className="mt-1 divide-y divide-slate-100">
                  {others.map(alert => (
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
              </details>}
            </>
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
