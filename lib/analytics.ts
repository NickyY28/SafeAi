export interface UsageRow {
  date: string;
  service: string;
  requests: number;
  errors: number;
  cost_usd: number;
  p95_ms?: number | null;
  p95_imputed?: boolean;
  service_identity_inferred?: boolean;
  cost_flag?: string;
}

export interface UsageFilters {
  service?: string;
  startDate?: string;
  endDate?: string;
}

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function aggregate(rows: readonly UsageRow[], observedOnly = false) {
  let totalRequests = 0;
  let totalErrors = 0;
  let costCents = 0;
  let latencySum = 0;
  let latencySamples = 0;
  for (const row of rows) {
    totalRequests += row.requests;
    totalErrors += row.errors;
    if (row.cost_usd >= 0 && !row.cost_flag) {
      costCents += Math.round(row.cost_usd * 100);
    }
    if (row.p95_ms != null && !(observedOnly && row.p95_imputed)) {
      latencySum += row.p95_ms;
      latencySamples++;
    }
  }
  return {
    totalRequests,
    totalErrors,
    errorRatePct: totalRequests > 0 ? totalErrors / totalRequests * 100 : null,
    validCostUsd: costCents / 100,
    meanP95Ms: latencySamples > 0 ? latencySum / latencySamples : null,
    latencySamples,
  };
}

function groupBy(rows: readonly UsageRow[], key: "date" | "service") {
  const groups = new Map<string, UsageRow[]>();
  for (const row of rows) {
    const name = row[key];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(row);
  }
  return [...groups.keys()].sort().map(name => [name, groups.get(name)!] as const);
}

function offsetDay(day: string, offset: number) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function increase(previous: number | null, latest: number | null) {
  return previous !== null && latest !== null && latest > previous;
}

export function detectDegradation(rows: readonly UsageRow[], service?: string) {
  const endDate = rows.reduce((latest, row) => row.date > latest ? row.date : latest, "");
  if (!endDate) return { windows: null, comparisons: [] };
  const windows = {
    latest: { startDate: offsetDay(endDate, -6), endDate },
    previous: { startDate: offsetDay(endDate, -13), endDate: offsetDay(endDate, -7) },
  };
  const candidates = rows.filter(row =>
    row.date >= windows.previous.startDate && (!service || row.service === service));
  const comparisons = groupBy(candidates, "service").map(([name, group]) => {
    const dayCounts = new Map(groupBy(group, "date").map(([day, rows]) => [day, rows.length]));
    const uncontested = group.filter(row => dayCounts.get(row.date) === 1);
    const previousRows = uncontested.filter(row => row.date < windows.latest.startDate);
    const latestRows = uncontested.filter(row => row.date >= windows.latest.startDate);
    const previous = aggregate(previousRows, true);
    const latest = aggregate(latestRows, true);
    return {
      service: name,
      previous: {
        errorRatePct: previous.errorRatePct, meanP95Ms: previous.meanP95Ms,
        latencySamples: previous.latencySamples,
        daysWithData: new Set(previousRows.map(row => row.date)).size,
      },
      latest: {
        errorRatePct: latest.errorRatePct, meanP95Ms: latest.meanP95Ms,
        latencySamples: latest.latencySamples,
        daysWithData: new Set(latestRows.map(row => row.date)).size,
      },
      errorRateIncreased: increase(previous.errorRatePct, latest.errorRatePct),
      latencyIncreased: increase(previous.meanP95Ms, latest.meanP95Ms),
    };
  });
  return { windows, comparisons };
}

export function analyzeUsage(rows: readonly UsageRow[], filters: UsageFilters) {
  const filtered = rows.filter(row =>
    (!filters.service || row.service === filters.service) &&
    (!filters.startDate || row.date >= filters.startDate) &&
    (!filters.endDate || row.date <= filters.endDate));
  return {
    empty: filtered.length === 0,
    totals: aggregate(filtered),
    daily: groupBy(filtered, "date").map(([date, group]) => ({ date, ...aggregate(group) })),
    services: groupBy(filtered, "service").map(([service, group]) =>
      ({ service, ...aggregate(group) })),
    degradation: detectDegradation(rows, filters.service),
  };
}



