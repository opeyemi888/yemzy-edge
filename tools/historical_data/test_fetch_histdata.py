import json
import tempfile
import unittest
import zipfile
from datetime import date, datetime
from pathlib import Path
from types import SimpleNamespace

from fetch_histdata import assess_month_coverage, completed_month, inspect_provider_archive, month_ranges, write_ticks_csv


class HistDataFetchAdapterTests(unittest.TestCase):
    def test_month_ranges_handles_partial_first_and_last_month(self):
        self.assertEqual(
            list(month_ranges(date(2000, 5, 20), date(2000, 7, 3))),
            [
                (date(2000, 5, 20), date(2000, 5, 31)),
                (date(2000, 6, 1), date(2000, 6, 30)),
                (date(2000, 7, 1), date(2000, 7, 3)),
            ],
        )

    def test_tick_rows_are_written_in_histdata_est_format(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "ticks.csv"
            rows = [
                SimpleNamespace(datetime=datetime(2000, 5, 30, 0, 0, 0, 123000), bid=1.1, ask=1.1005),
            ]
            self.assertEqual(write_ticks_csv(rows, path), 1)
            self.assertEqual(path.read_text(), "20000530 000000123,1.1,1.1005,0\n")

    def test_partial_month_is_rejected_when_end_of_month_is_missing(self):
        stamps = [
            datetime(2026, 11, 2, 0, 0),
            datetime(2026, 11, 6, 23, 0),
            datetime(2026, 11, 9, 0, 0),
            datetime(2026, 11, 13, 23, 0),
        ]
        coverage = assess_month_coverage(stamps, date(2026, 11, 1), date(2026, 11, 30))
        self.assertEqual(coverage["status"], "incomplete")
        self.assertIn("missing_month_end_coverage", coverage["reason"])
        self.assertEqual(coverage["lastObservedDate"], "2026-11-13")

    def test_full_weekday_coverage_passes_with_weekend_boundaries(self):
        stamps = []
        cursor = date(2026, 11, 2)
        while cursor <= date(2026, 11, 30):
            if cursor.weekday() < 5:
                stamps.append(datetime.combine(cursor, datetime.min.time()))
            cursor = date.fromordinal(cursor.toordinal() + 1)
        coverage = assess_month_coverage(stamps, date(2026, 11, 1), date(2026, 11, 30))
        self.assertEqual(coverage["status"], "complete")
        self.assertEqual(coverage["coveredWeekdays"], coverage["expectedWeekdays"])

    def test_raw_provider_archive_inspection_reports_actual_csv_bounds(self):
        with tempfile.TemporaryDirectory() as tmp:
            archive_path = Path(tmp) / "provider.zip"
            with zipfile.ZipFile(archive_path, "w", zipfile.ZIP_DEFLATED) as archive:
                archive.writestr(
                    "DAT_ASCII_EURUSD_T_202611.csv",
                    "20261102 000000000,1.1,1.2,0\\n"
                    "20261113 235959000,1.1,1.2,0\\n",
                )
                archive.writestr("readme.txt", "HistData test archive")
            details = inspect_provider_archive(archive_path)
            self.assertTrue(details["validZip"])
            self.assertEqual(details["csvRows"], 2)
            self.assertEqual(details["firstRawTimestamp"], "20261102 000000000")
            self.assertEqual(details["lastRawTimestamp"], "20261113 235959000")
            self.assertEqual(len(details["sha256"]), 64)

    def test_completed_month_requires_matching_manifest_and_data_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            folder = root / "EURUSD" / "2000-05"
            folder.mkdir(parents=True)
            data = folder / "EURUSD_1m_bid-ask.jsonl.gz"
            data.write_bytes(b"compressed-candles")
            manifest = {
                "symbol": "EURUSD",
                "providerPeriod": "2000-05",
                "sourceLicenseStatus": "PERSONAL_PRIVATE_ONLY_NOT_FOR_EDGE_DISTRIBUTION",
                "dataFile": data.name,
                "inputRows": 42,
                "candleCount": 12,
                "coverage": {"status": "complete"},
            }
            (folder / "EURUSD_manifest.json").write_text(json.dumps(manifest))
            self.assertEqual(completed_month(root, "EURUSD", "2000-05")["status"], "already_complete")
            self.assertIsNone(completed_month(root, "GBPUSD", "2000-05"))


if __name__ == "__main__":
    unittest.main()
