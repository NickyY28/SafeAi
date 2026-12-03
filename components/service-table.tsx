"use client";

import { useState } from "react";
import { Card, CardHeader } from "./ui/card";
import { count, millis, percent, usd } from "./usage-format";
import type { UsageResponse } from "./usage-types";

type Service = UsageResponse["services"][number];
type SortKey = "service" | "totalRequests" | "errorRatePct" | "meanP95Ms" | "validCostUsd";
const columns: { key: SortKey; label: string; format: (row: Service) => string }[] = [
  { key: "service", label: "Service", format: row => row.service },
  { key: "totalRequests", label: "Requests", format: row => count(row.totalRequests) },
  { key: "errorRatePct", label: "Error rate", format: row => percent(row.errorRatePct) },
  { key: "meanP95Ms", label: "Mean p95", format: row => millis(row.meanP95Ms) },
  { key: "validCostUsd", label: "Cost", format: row => usd(row.validCostUsd) },
];

type Comparison = UsageResponse["degradation"]["comparisons"][number];

function WeeklyChange({ previous, latest }: { previous: number | null; latest: number | null }) {
  if (previous === null || latest === null || previous === latest) return null;
  const worse = latest > previous;
  return (
    <span className={worse
      ? "rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800"
      : "rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-800"}>
      {worse ? "Worse" : "Improved"}
    </span>
  );
}

export function ServiceTable({ rows, comparisons }: { rows: Service[]; comparisons: Comparison[] }) {
  const byService = new Map(comparisons.map(item => [item.service, item]));
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({
    key: "totalRequests", ascending: false,
  });
  const ordered = [...rows].sort((a, b) => {
    const left = a[sort.key], right = b[sort.key];
    if (left === null) return right === null ? 0 : 1;
    if (right === null) return -1;
    const difference = typeof left === "number" && typeof right === "number"
      ? left - right : String(left).localeCompare(String(right));
    return sort.ascending ? difference : -difference;
  });
  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-4">
        <h2 className="font-semibold">Service performance</h2>
        <p className="mt-1 text-xs text-slate-600">
          Values follow the date filter. Status compares the latest seven days with the previous seven.
        </p>
      </CardHeader>
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {columns.map(({ key, label }) => (
                <th key={key} scope="col" className={key === "service" ? "text-left" : "text-right"}
                  aria-sort={sort.key === key ? (sort.ascending ? "ascending" : "descending") : "none"}>
                  <button className="w-full cursor-pointer px-5 py-3 text-inherit hover:bg-slate-100"
                    onClick={() => setSort({ key, ascending: sort.key === key ? !sort.ascending : key === "service" })}>
                    {label}{sort.key === key && <span aria-hidden="true"> {sort.ascending ? "↑" : "↓"}</span>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordered.map(row => (
              <tr key={row.service} className="border-t border-slate-100">
                {columns.map(({ key, format }) => key === "service"
                  ? <th key={key} scope="row" className="px-5 py-3 text-left font-medium">{format(row)}</th>
                  : <td key={key} className="px-5 py-3 text-right tabular-nums">
                      <span className="inline-flex flex-wrap items-center justify-end gap-2">
                        {format(row)}
                        {(key === "errorRatePct" || key === "meanP95Ms") && (
                          <WeeklyChange
                            previous={byService.get(row.service)?.previous[key] ?? null}
                            latest={byService.get(row.service)?.latest[key] ?? null}
                          />
                        )}
                      </span>
                    </td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
