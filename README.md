# SafeAI Service Operations Dashboard

- A morning dashboard for reviewing 30 days of traffic, errors, latency, and cost across eight services.
- Three KPIs, service and date filters, daily charts, a sortable service table, and an **Inspect** action on the top alert.
- Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui Card components, Recharts, Vitest, and a Python cleaner.

## Run and deploy

- Requires Node.js 20.19+ and Python 3.10+ on the build host. Set `PYTHON` if the executable has a different name.
- Install once with `npm ci`. Run `npm run dev` and open [localhost:3000](http://localhost:3000).
- Production uses `npm run build` followed by `npm start`. The build generates the report when needed and includes it in the API's runtime files.
- The source is [data/service-usage.json](data/service-usage.json). The [cleaned reference](data/service-usage-cleaned.json) is used to verify the output.
- Optional overrides are `USAGE_SOURCE_PATH` and `USAGE_REPORT_PATH`. Use a new report path to regenerate data and provide that file at runtime for custom deployments.

## Data cleaning

- Removed one exact October 12 duplicate, lowercased names, and sorted by date, service, and region.
- Inferred that the conflicting October 19 `Payments-API` row belonged to `web-gateway`. It filled the sole service-day gap, and its 46 ms p95 fit the gateway's uncontested latency range in that region. Ambiguous conflicts stay in the audit.
- Filled two missing p95 values with unweighted observed service means rounded to two decimals. Unresolved service-days and previously imputed values do not contribute. Values stay missing if there is no mean.
- Preserved and flagged the October 9 `search` cost of -$130.28. The audit preserves inference and imputation metadata and validates one row per service per day.
- All 240 generated records matched the supplied cleaned reference. The original file is unchanged.

## API and metrics

- Example request: `GET /api/usage?service=search&startDate=2026-10-24&endDate=2026-10-30`. Filters are optional, dates inclusive, and service matching case-insensitive.
- Returns totals, daily and per-service metrics, weekly comparisons, and dataset-wide quality warnings. Invalid filters return `400`, empty results return `200` with `empty: true`, and an unavailable report returns `503`.
- Error rate is total errors divided by total requests, with `null` for zero requests. Cost sums non-negative, unflagged amounts. Chart latency averages the available daily p95 summaries, including imputed values.
- Weekly comparisons use the dataset's latest date and available observations across two seven-day windows. Service filters scope the comparisons. Date filters scope KPIs, charts, and table values. Repeated service-days are excluded from comparisons, and missing or imputed latency cannot affect the p95 comparison.
- Red **Worse** means a higher error rate or p95. Green **Improved** means a lower value. Alerts rank error-rate increases first, with latency increase breaking ties.

## Checks and next improvement

- `npm test` runs analytics tests. `python -B -m unittest -v` runs cleaner tests. `npm run build` checks the production build.
- With more time, tune service-specific alert thresholds and minimum sample counts to reduce noise from small changes.
