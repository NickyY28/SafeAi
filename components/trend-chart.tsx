"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader } from "./ui/card";
import { count, millis, percent, shortDay } from "./usage-format";
import type { UsageResponse } from "./usage-types";

type Metric = "totalRequests" | "errorRatePct" | "meanP95Ms";

const metrics = {
  totalRequests: { title: "Requests", color: "#2461a8", format: count,
    tick: (value: number) => Intl.NumberFormat("en", { notation: "compact" }).format(value) },
  errorRatePct: { title: "Error rate", color: "#a64034", format: percent, tick: percent },
  meanP95Ms: { title: "Mean p95 latency", color: "#13776a", format: millis,
    tick: (value: number) => String(value) },
};

export function TrendChart({ data, metric }: { data: UsageResponse["daily"]; metric: Metric }) {
  const { title, color, format, tick } = metrics[metric];
  const latest = [...data].reverse().find(row => row[metric] !== null);
  return (
    <Card aria-label={title + " trend"} className="min-w-0">
      <CardHeader>
        <h3 className="text-sm font-semibold">{title}</h3>
        {latest && <p className="mt-1 flex items-baseline gap-2">
          <strong className="text-xl tabular-nums">{format(Number(latest[metric]))}</strong>
          <span className="text-xs text-slate-600">{shortDay(latest.date)}</span>
        </p>}
      </CardHeader>
      <CardContent className="pt-4">
        {latest ? (
          <div className="h-44 min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={data} margin={{ top: 5, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="date" tickFormatter={shortDay} tickLine={false}
                  minTickGap={20} tick={{ fontSize: 11 }} />
                <YAxis width={52} tickFormatter={tick} tickLine={false}
                  tick={{ fontSize: 11 }} />
                <Tooltip labelFormatter={value => shortDay(String(value))}
                  formatter={value => [format(Number(value)), title]} />
                <Line dataKey={metric} type="linear" stroke={color} strokeWidth={2}
                  dot={data.length === 1} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="flex h-44 items-center justify-center text-sm text-slate-500">No observations</p>}
      </CardContent>
    </Card>
  );
}
