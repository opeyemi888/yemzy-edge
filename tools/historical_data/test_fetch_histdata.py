import tempfile
import unittest
from datetime import date, datetime
from pathlib import Path
from types import SimpleNamespace

from fetch_histdata import month_ranges, write_ticks_csv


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


if __name__ == "__main__":
    unittest.main()
