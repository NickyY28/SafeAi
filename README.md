# Service usage cleaning

Requires Python 3.10 or later and uses only the standard library. Run from this directory in PowerShell.

```powershell
python -B service_usage.py "$env:USERPROFILE/Downloads/service-usage.json" --output service-usage-report.json
python -B -m unittest -v
```

The report contains `records` and `audit`. Omit `--output` to print the report. The CLI reads the input and creates an output file exclusively, so it refuses to overwrite an existing file. Use a fresh output path for each run. For programmatic use, import `clean_records` to get a tuple of cleaned rows and audit, or call `detect_degradation` on cleaned rows.

## Cleaning and validation assumptions

- Input is a JSON array of daily rows with ISO calendar dates, service and region strings, finite numeric costs, and numeric, null, or absent `p95_ms`. Other fields are carried through. Exact duplicates match across all original fields, ignoring object key order. The first occurrence is retained. Deduplication precedes lowercasing.
- The expected grain is one row per service per calendar day across all regions. The default roster is all normalized names and the default window is the inclusive minimum and maximum dates. Supply repeated `--service` options and `--start` and `--end` to validate against an independent roster and window, including entirely absent services or days outside the observed bounds. Coverage reports missing, repeated, and unexpected keys. An empty expectation is invalid. Invalid coverage is reported in JSON and still allows the CLI to emit results.
- A repeated normalized service-day is an identity conflict. To infer a change, require exactly two rows at that key, exactly one expected service absent that day, two or more uncontested observed latencies for each service in the shared region, and a unique split where each row's latency fits only its proposed service's observed range. Competing proposals for the same gap are left unresolved. The row carries `service_identity_inferred`, and the audit records the original spelling, old normalized name, new name, latency, ranges, and rule. This is a heuristic based on coverage and historical latency. Unresolved rows are retained and appear in the coverage report.
- Missing latency uses the unweighted arithmetic mean of available observed p95 values for the corrected service, across the full input window and all regions, rounded to two decimals. Contested service-days and previously imputed values do not contribute. Filled rows carry `p95_imputed`. When no mean is available the value stays missing and the audit lists the affected key. These are retrospective estimates.
- Negative costs retain their signed values and receive `cost_flag: negative_cost_unverified`. Rows sort by date, service, then region, with input order breaking remaining ties.
- Degradation is a p95 increase of at least 50% over the previous eligible observation for that service by default. Set `--degradation-increase` to change the fractional threshold. Missing and imputed values and contested service-days can neither trigger nor become a baseline. Comparisons can span gaps and require a positive baseline. Observed latencies on identity-corrected rows can participate.

## Dataset inspection

The original contains 241 rows across October 1–30, 2026. The supplied cleaned reference contains 240 rows and covers all 240 expected service-days across eight services.

- The October 12 `payments-api` row appears twice in the original.
- On October 19, `Payments-API` conflicts with `payments-api` after lowercasing. Its 46 ms p95 fits the observed regional range for `web-gateway` (41–52 ms), the sole missing service that day. The other row's 183 ms p95 fits the `payments-api` range (162–204 ms). The supplied reference records the same inference.
- Missing values are filled with 427.62 ms for `media-resize` on October 5 and 97.24 ms for `auth-api` on October 15.
- The October 9 `search` cost of −130.28 USD is preserved and flagged.

## Dashboard

Requires Node.js 20.19 or later and Python 3.10 or later. Install dependencies once with `npm ci`, then run `npm run dev` and open http://localhost:3000. This command prepares the report with the existing Python cleaner and starts Next.js. It uses `~/Downloads/service-usage.json` when present and otherwise tries the assignment dataset URL. Set `USAGE_SOURCE_PATH` to use a local copy elsewhere or `PYTHON` to select a Python executable. Set `USAGE_REPORT_PATH` to load an existing report or generate one at a new path. The startup scripts reuse an existing report. To refresh the data, point them at a new output path.

Run `npm test` for Vitest analytics tests, `python -B -m unittest -v` for the cleaner tests, and `npm run build` for the production build. After building, run `npm start` to launch the production server.

### API and metrics

- `GET /api/usage?service=search&startDate=2026-10-24&endDate=2026-10-30` returns totals, daily trends, per-service metrics, degradation comparisons and data quality warnings. Each filter is optional. Service matching is case-insensitive and date bounds are inclusive. Malformed, repeated, unsupported, or reversed filters return HTTP 400. Valid filters with no matching rows return HTTP 200 with `empty: true`, empty chart and table series, zero additive totals, and null undefined metrics. A missing or invalid report returns HTTP 503.
- Error rates divide summed errors by summed requests. Zero requests yield a null rate. Operational cost sums non-negative, unflagged USD amounts, rounded to cents per row. Daily and per-service latency use the mean of available row-level p95 values, including imputations. This summarizes reported percentiles and does not estimate a request-level percentile.
- Degradation compares two seven-calendar-day windows ending at the latest date in the full dataset. Service filters limit alert scope. Date filters affect KPI, chart and table metrics. Any strictly higher comparable error rate or mean p95 is flagged. Missing and imputed latency are excluded from both windows, and repeated service-days are excluded from both metrics. Incomplete windows use available service-days, with sample counts in the API. Undefined metrics have a null value and a false increase flag.
- Data quality counts cover the full dataset. The Python audit carries the details behind coverage and inferred identities.

### With more time

Set service-specific alert thresholds and minimum sample requirements with operations staff. The current strict increase rule is transparent and catches regressions, but small changes in a quiet week can generate noise.

