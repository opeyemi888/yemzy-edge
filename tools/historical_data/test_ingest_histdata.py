import gzip
import json
import tempfile
import unittest
from pathlib import Path

from ingest_histdata import ingest, parse_timestamp


class HistoricalIngestionTests(unittest.TestCase):
    def test_fixed_est_converts_to_utc(self):
        # 2000-05-30 00:00:00.000 at UTC-05:00 becomes 05:00 UTC.
        self.assertEqual(parse_timestamp("20000530 000000000", -5), 959662800000)

    def test_ingestion_normalises_quotes_and_preserves_gaps(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "DAT_ASCII_EURUSD_T_200005.csv"
            source.write_text(
                "20000530 000000000,1.1005,1.1000,0\n"
                "20000530 000030000,1.1007,1.1002,0\n"
                "20000530 000200000,1.1008,1.1003,0\n",
                encoding="utf-8",
            )
            manifest = ingest(source, root / "out", "EURUSD")
            self.assertTrue(manifest["quoteColumnsSwapped"])
            self.assertEqual(manifest["candleCount"], 2)
            self.assertEqual(manifest["gaps"]["missingMinuteCount"], 1)
            self.assertEqual(manifest["missingCandlesSynthesised"], 0)
            data_path = root / "out" / manifest["dataFile"]
            with gzip.open(data_path, "rt", encoding="utf-8") as handle:
                candles = [json.loads(line) for line in handle]
            self.assertEqual(candles[0]["bidOpen"], 1.1)
            self.assertEqual(candles[0]["askOpen"], 1.1005)
            self.assertEqual(candles[0]["ticks"], 2)


if __name__ == "__main__":
    unittest.main()
