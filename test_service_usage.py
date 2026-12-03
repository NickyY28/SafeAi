from copy import deepcopy
import unittest

from service_usage import clean_records, detect_degradation


def row(day, service, latency, cost=10):
    return {"date": f"2026-10-{day:02}", "service": service, "region": "test-region",
            "requests": 100, "errors": 1, "p95_ms": latency, "cost_usd": cost}


class CleaningTests(unittest.TestCase):
    def test_duplicate_case_sort_negative_cost_and_service_mean(self):
        first = row(1, "API", 10, -5)
        records = [row(3, "api", 30), first, row(2, "api", None),
                   dict(reversed(list(first.items())))]
        original = deepcopy(records)
        cleaned, audit = clean_records(records)
        self.assertEqual(original, records)
        self.assertEqual(audit["duplicates_removed"], 1)
        self.assertTrue(audit["coverage"]["valid"])
        self.assertEqual([r["date"] for r in cleaned],
                         [f"2026-10-0{day}" for day in (1, 2, 3)])
        self.assertEqual({r["service"] for r in cleaned}, {"api"})
        self.assertEqual(cleaned[0]["cost_usd"], -5)
        self.assertEqual(cleaned[0]["cost_flag"], "negative_cost_unverified")
        self.assertEqual(cleaned[1]["p95_ms"], 20)
        self.assertTrue(cleaned[1]["p95_imputed"])
        self.assertEqual(clean_records(cleaned)[0], cleaned)

    def test_identity_inference_keeps_evidence(self):
        records = [row(1, "api", 95), row(2, "api", 105),
                   row(1, "gateway", 40), row(2, "gateway", 50),
                   row(3, "api", 100), row(3, "API", 45)]
        cleaned, audit = clean_records(records)
        self.assertTrue(audit["coverage"]["valid"])
        self.assertTrue(cleaned[-1]["service_identity_inferred"])
        self.assertEqual(cleaned[-1]["service"], "gateway")
        evidence, = audit["identity_corrections"]
        self.assertEqual(evidence["original_service"], "API")
        self.assertEqual(evidence["target_range_ms"], [40, 50])

    def test_ambiguous_conflict_and_missing_calendar_day(self):
        records = [row(1, "api", 100), row(1, "gateway", 100),
                   row(3, "api", 100), row(3, "api", 101)]
        cleaned, audit = clean_records(records)
        self.assertFalse(audit["coverage"]["valid"])
        self.assertEqual(len(cleaned), 4)
        self.assertEqual(audit["identity_corrections"], [])
        self.assertEqual(audit["coverage"]["repeated"], [["2026-10-03", "api"]])
        self.assertEqual(audit["coverage"]["missing"], [
            ["2026-10-02", "api"], ["2026-10-02", "gateway"], ["2026-10-03", "gateway"]])

    def test_no_observations_and_explicit_coverage(self):
        records = [row(2, "api", None), row(2, "unexpected", 100)]
        cleaned, audit = clean_records(records, expected_services=["API"],
                                       start="2026-10-01", end="2026-10-02")
        self.assertIsNone(cleaned[0]["p95_ms"])
        self.assertEqual(audit["unresolved_latency"], [["2026-10-02", "api"]])
        self.assertEqual(audit["coverage"]["missing"], [["2026-10-01", "api"]])
        self.assertEqual(audit["coverage"]["unexpected"], [["2026-10-02", "unexpected"]])

    def test_imputed_rows_never_trigger_or_set_degradation_baselines(self):
        rows = [row(1, "api", 100), {**row(2, "api", 1000), "p95_imputed": True},
                row(3, "api", 150)]
        finding, = detect_degradation(rows)
        self.assertEqual(finding["date"], "2026-10-03")
        self.assertEqual(finding["baseline_date"], "2026-10-01")

    def test_previously_imputed_rows_do_not_contribute_to_mean(self):
        rows = [row(1, "api", 100), {**row(2, "api", 1000), "p95_imputed": True},
                row(3, "api", None)]
        self.assertEqual(clean_records(rows)[0][-1]["p95_ms"], 100)


if __name__ == "__main__":
    unittest.main()
