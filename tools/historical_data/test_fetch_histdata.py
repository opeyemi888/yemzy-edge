import json
import tempfile
import unittest
from datetime import date, datetime
from pathlib import Path
from types import SimpleNamespace

from fetch_histdata import completed_month, month_ranges, write_ticks_csv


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
            self.assertEqual(path.read_text(), "20000530 000000123,1.1,1.1005,0\\n")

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
            }
            (folder / "EURUSD_manifest.json").write_text(json.dumps(manifest))
            self.assertEqual(completed_month(root, "EURUSD", "2000-05")["status"], "already_complete")
            self.assertIsNone(completed_month(root, "GBPUSD", "2000-05"))


if __name__ == "__main__":
    unittest.main()
