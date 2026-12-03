"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ServiceTable } from "./service-table";
import { TrendChart } from "./trend-chart";
import { UsageAlerts } from "./usage-alerts";
import { Card, CardContent, CardHeader } from "./ui/card";
import { count, percent, shortDay, usd } from "./usage-format";
import type { UsageResponse } from "./usage-types";

const emptyFilters = { service: "", startDate: "", endDate: "" };
const inputClass = "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm";
type LoadState = { status: "loading" } | { status: "error"; error: string }
  | { status: "ready"; data: UsageResponse };

export function Dashboard() {
  const [draft, setDraft] = useState(emptyFilters);
  const [query, setQuery] = useState("");
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [availableServices, setAvailableServices] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/usage" + (query ? "?" + query : ""),
          { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to load service usage.");
        if (controller.signal.aborted) return;
        if (!query) setAvailableServices(data.services.map((row: { service: string }) => row.service));
        setState({ status: "ready", data });
      } catch (error) {
        if (!controller.signal.aborted) setState({ status: "error",
          error: error instanceof Error ? error.message : "Unable to load service usage." });
      }
    }
    void load();
    return () => controller.abort();
  }, [query, retry]);

  function updateQuery(nextQuery: string) {
    if (nextQuery === query && state.status !== "error") return;
    setState({ status: "loading" });
    setQuery(nextQuery);
    setRetry(value => value + 1);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(draft)) if (value) params.set(key, value);
    updateQuery(params.toString());
  }

  function review(service: string, startDate: string, endDate: string) {
    const filters = { service, startDate, endDate };
    setDraft(filters);
    updateQuery(new URLSearchParams(filters).toString());
  }

  const data = state.status === "ready" ? state.data : null;
  return (
    <main className="mx-auto max-w-7xl px-4 py-7 md:px-8 md:py-10">
      <header className="mb-6 border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Service Operations</h1>
        <p className="mt-1 text-sm text-slate-600">Usage, cost, and performance across your services</p>
      </header>

      <form onSubmit={apply} className="mb-5 grid items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3 lg:grid-cols-[1.4fr_1fr_1fr_auto]">
        <label className="space-y-1 text-sm font-medium">
          <span>Service</span>
          <select className={inputClass} value={draft.service}
            onChange={event => setDraft({ ...draft, service: event.target.value })}>
            <option value="">All services</option>
            {availableServices.map(service => <option key={service}>{service}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Start date</span>
          <input className={inputClass} type="date" value={draft.startDate} max={draft.endDate || undefined}
            onChange={event => setDraft({ ...draft, startDate: event.target.value })} />
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>End date</span>
          <input className={inputClass} type="date" value={draft.endDate} min={draft.startDate || undefined}
            onChange={event => setDraft({ ...draft, endDate: event.target.value })} />
        </label>
        <div className="flex gap-2">
          <button className="h-10 cursor-pointer rounded-md bg-blue-900 px-4 text-sm font-medium text-white hover:bg-blue-800">Apply</button>
          <button type="button" className="h-10 cursor-pointer rounded-md border border-slate-300 px-4 text-sm hover:bg-slate-50"
            onClick={() => { setDraft(emptyFilters); updateQuery(""); }}>Reset</button>
        </div>
      </form>

      {state.status === "loading" && <p role="status" className="rounded-xl border border-slate-200 bg-white p-5 text-sm">Loading usage…</p>}
      {state.status === "error" && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-900">
          <p>{state.error}</p>
          <button onClick={() => updateQuery(query)} className="mt-2 cursor-pointer font-semibold underline">Retry</button>
        </div>
      )}
      {data && <div className="space-y-5">
        {data.empty ? <p role="status" className="rounded-xl border border-slate-200 bg-white p-5 text-sm">No usage records match these filters.</p> : (
          <section aria-label="Key metrics">
            <p className="mb-2 text-sm text-slate-600">
              {shortDay(data.daily[0].date)}?{shortDay(data.daily[data.daily.length - 1].date)}
              {" ? "}{data.services.length} {data.services.length === 1 ? "service" : "services"}
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
            {[
              ["Total requests", count(data.totals.totalRequests)],
              ["Error rate", percent(data.totals.errorRatePct)],
              ["Operational cost", usd(data.totals.validCostUsd)],
            ].map(([label, value]) => (
              <Card key={label}>
                <CardHeader><h2 className="text-sm font-medium text-slate-600">{label}</h2></CardHeader>
                <CardContent className="pt-1"><p className="text-2xl font-semibold tabular-nums">{value}</p></CardContent>
              </Card>
            ))}
            </div>
          </section>
        )}
        <UsageAlerts data={data} onReview={review} />
        {!data.empty && <>
          <section aria-labelledby="trend-heading">
            <h2 id="trend-heading" className="mb-3 font-semibold">Daily trends</h2>
            <div className="grid gap-4 lg:grid-cols-3">
              <TrendChart data={data.daily} metric="totalRequests" />
              <TrendChart data={data.daily} metric="errorRatePct" />
              <TrendChart data={data.daily} metric="meanP95Ms" />
            </div>
          </section>
          <ServiceTable rows={data.services} comparisons={data.degradation.comparisons} />
        </>}
      </div>}
    </main>
  );
}
