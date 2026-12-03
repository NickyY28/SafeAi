"""Deterministic cleaning and latency analysis for daily service usage."""
import argparse
from collections import Counter, defaultdict
from copy import deepcopy
from datetime import date, timedelta
import json
from math import isfinite
from pathlib import Path
from statistics import mean


def parse_day(value):
    day = date.fromisoformat(value)
    if day.isoformat() != value:
        raise ValueError(f"Expected YYYY-MM-DD, got {value!r}")
    return day


def observed_latency(row):
    return row.get("p95_ms") is not None and not row.get("p95_imputed")


def group_by_service_day(rows):
    groups = defaultdict(list)
    for row in rows:
        groups[row["date"], row["service"]].append(row)
    return groups


def infer_identities(groups, services, original_names):
    # Learn regional latency ranges only from uncontested, observed rows.
    history = defaultdict(list)
    for (_, service), group in groups.items():
        if len(group) == 1 and observed_latency(group[0]):
            row = group[0]
            history[service, row["region"]].append(row["p95_ms"])

    ranges = {key: (min(values), max(values)) for key, values in history.items()
              if len(values) >= 2}
    corrections = []
    conflicts = []
    for (day, service), group in sorted(groups.items()):
        if len(group) < 2:
            continue
        conflicts.append({"date": day, "service": service, "count": len(group)})
        if len(group) != 2:
            continue
        gaps = sorted(name for name in services if (day, name) not in groups)
        if len(gaps) != 1:
            continue
        target = gaps[0]
        for row, peer in (group, group[::-1]):
            if not (observed_latency(row) and observed_latency(peer)):
                continue
            source_range = ranges.get((service, row["region"]))
            target_range = ranges.get((target, row["region"]))
            if not source_range or not target_range or peer["region"] != row["region"]:
                continue
            source_min, source_max = source_range
            target_min, target_max = target_range
            latency = row["p95_ms"]
            if (source_min <= peer["p95_ms"] <= source_max
                    and not target_min <= peer["p95_ms"] <= target_max
                    and target_min <= latency <= target_max
                    and not source_min <= latency <= source_max):
                evidence = {
                    "date": day, "region": row["region"], "from_service": service,
                    "original_service": original_names[id(row)], "to_service": target,
                    "observed_p95_ms": latency,
                    "source_range_ms": list(source_range),
                    "target_range_ms": list(target_range),
                    "method": "unique_service_day_gap_and_regional_latency_match",
                }
                corrections.append((row, evidence))

    # Multiple conflicts can propose the same missing service-day.
    destinations = Counter((e["date"], e["to_service"]) for _, e in corrections)
    applied = []
    for row, evidence in corrections:
        if destinations[evidence["date"], evidence["to_service"]] == 1:
            row["service"] = evidence["to_service"]
            row["service_identity_inferred"] = True
            applied.append(evidence)
    return conflicts, applied


def validate_coverage(groups, services, first_day, last_day):
    expected = set()
    if first_day is not None:
        days = (last_day - first_day).days + 1
        expected = {((first_day + timedelta(days=i)).isoformat(), service)
                    for i in range(days) for service in services}
    missing = sorted(expected - groups.keys())
    unexpected = sorted(groups.keys() - expected)
    repeated = sorted(key for key, group in groups.items() if len(group) > 1)
    return {
        "valid": bool(expected) and not (missing or unexpected or repeated),
        "expected_service_days": len(expected),
        "missing": [list(key) for key in missing],
        "unexpected": [list(key) for key in unexpected],
        "repeated": [list(key) for key in repeated],
    }


def detect_degradation(rows, *, increase=0.5):
    """Report p95 increases relative to the previous observed service-day."""
    if not isfinite(increase) or increase <= 0:
        raise ValueError("increase must be finite and positive")
    previous = {}
    findings = []
    groups = group_by_service_day(rows)
    for (day, service), group in sorted(groups.items()):
        if len(group) != 1 or not observed_latency(group[0]):
            continue
        latency = group[0]["p95_ms"]
        if service in previous:
            baseline_day, baseline = previous[service]
            if baseline > 0 and latency >= baseline * (1 + increase):
                findings.append({"date": day, "service": service, "p95_ms": latency,
                                 "baseline_date": baseline_day, "baseline_p95_ms": baseline})
        previous[service] = day, latency
    return findings


def clean_records(records, *, expected_services=None, start=None, end=None,
                  degradation_increase=0.5):
    """Return independent cleaned rows and an audit dictionary."""
    rows = []
    seen = set()
    original_names = {}
    duplicates = 0
    for record in records:
        parse_day(record["date"])
        for key in ("p95_ms", "cost_usd"):
            value = record.get(key)
            if key == "p95_ms" and value is None:
                continue
            if type(value) not in (int, float) or not isfinite(value):
                raise ValueError(f"{key} must be a finite number")
        signature = json.dumps(record, sort_keys=True, allow_nan=False)
        if signature in seen:
            duplicates += 1
            continue
        seen.add(signature)
        row = deepcopy(record)
        row["service"] = record["service"].lower()
        original_names[id(row)] = record["service"]
        rows.append(row)

    services = ({row["service"] for row in rows} if expected_services is None
                else {service.lower() for service in expected_services})
    dates = [row["date"] for row in rows]
    first_day = parse_day(start or min(dates)) if start or dates else None
    last_day = parse_day(end or max(dates)) if end or dates else None
    if (first_day is None) != (last_day is None) or (
        first_day is not None and first_day > last_day
    ):
        raise ValueError("Coverage requires an ordered start and end date")

    conflicts, corrections = infer_identities(group_by_service_day(rows), services, original_names)
    groups = group_by_service_day(rows)
    samples = defaultdict(list)
    for group in groups.values():
        if len(group) == 1 and observed_latency(group[0]):
            row = group[0]
            samples[row["service"]].append(row["p95_ms"])
    means = {service: round(mean(values), 2) for service, values in samples.items()}

    unresolved_latency = []
    rows.sort(key=lambda row: (row["date"], row["service"], row["region"]))
    for row in rows:
        if row.get("p95_ms") is None:
            service = row["service"]
            if service in means:
                row["p95_ms"] = means[service]
                row["p95_imputed"] = True
            else:
                unresolved_latency.append([row["date"], service])
        if row["cost_usd"] < 0:
            row["cost_flag"] = "negative_cost_unverified"

    return rows, {
        "duplicates_removed": duplicates,
        "identity_conflicts": conflicts,
        "identity_corrections": corrections,
        "coverage": validate_coverage(groups, services, first_day, last_day),
        "unresolved_latency": unresolved_latency,
        "degradation_increase": degradation_increase,
        "degradation": detect_degradation(rows, increase=degradation_increase),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--output", type=Path, help="New JSON file for records and audit")
    parser.add_argument("--service", action="append", help="Expected service, repeat as needed")
    parser.add_argument("--start")
    parser.add_argument("--end")
    parser.add_argument("--degradation-increase", type=float, default=0.5)
    args = parser.parse_args()

    records = json.loads(args.input.read_text(encoding="utf-8-sig"))
    if not isinstance(records, list) or any(not isinstance(row, dict) for row in records):
        parser.error("Input must be a JSON array of objects")
    rows, audit = clean_records(records, expected_services=args.service, start=args.start,
                                end=args.end, degradation_increase=args.degradation_increase)
    result = json.dumps({"records": rows, "audit": audit}, indent=2, allow_nan=False)
    if args.output:
        with args.output.open("x", encoding="utf-8", newline="\n") as stream:
            stream.write(result + "\n")
    else:
        print(result)


if __name__ == "__main__":
    main()
