#!/usr/bin/env python3
"""Fetch HistData ticks month-by-month for private research only.

This adapter intentionally has no upload or publishing path. HistData rights
must be separately cleared in writing before any shared EDGE use.
"""
from __future__ import annotations

import argparse
import calendar
import json
import sys
import tempfile
from datetime import date, datetime
from pathlib import Path
from typing import Iterable

from ingest_histdata import ingest


def month_ranges(start: date, end: date):
    year, month = start.year, start.month
    while (year, month) <= (end.year, end.month):
        first = date(year, month, 1)
        last = date(year, month, calendar.monthrange(year, month)[1])
        yield max(first, start), min(last, end)
        month += 1
        if month == 13:
            year += 1
            month = 1


def write_ticks_csv(rows: Iterable, path: Path) -> int:
    count = 0
    with path.open("w", encoding="utf-8", newline="") as handle:
        for row in rows:
            stamp = row.datetime
            if hasattr(stamp, "to_pydatetime"):
                stamp = stamp.to_pydatetime()
            if not isinstance(stamp, datetime):
                raise ValueError("provider returned a non-datetime tick timestamp")
            # histdata-fetcher returns naive HistData EST timestamps.
            stamp_text = stamp.strftime("%Y%m%d %H%M%S") + f"{stamp.microsecond // 1000:03d}"
            handle.write(f"{stamp_text},{float(row.bid):.10g},{float(row.ask):.10g},0\n")
            count += 1
    return count


def fetch_range(symbol: str, start: date, end: date, output: Path) -> list[dict]:
    try:
        from histdata_fetcher import fetch_data
    except ImportError as exc:
        raise RuntimeError("Install the optional client first: python -m pip install histdata-fetcher") from exc

    output.mkdir(parents=True, exist_ok=True)
    summaries = []
    for month_start, month_end in month_ranges(start, end):
        label = f"{month_start:%Y-%m}"
        print(f"Fetching {symbol} {label} (one request worker)...", flush=True)
        result = fetch_data(
            pair=symbol,
            start_date=month_start.isoformat(),
            end_date=month_end.isoformat(),
            timeframe="tick",
            output_format=None,
            max_workers=1,
        )
        if not result.ok:
            summaries.append({
                "month": label, "status": "unavailable",
                "failedPeriods": [str(item) for item in result.failed_periods],
            })
            continue

        with tempfile.TemporaryDirectory(prefix="yemzy-edge-histdata-") as temp:
            csv_path = Path(temp) / f"DAT_ASCII_{symbol}_T_{month_start:%Y%m}.csv"
            count = write_ticks_csv(result.data.itertuples(index=False), csv_path)
            if count == 0:
                summaries.append({"month": label, "status": "empty", "tickCount": 0})
                continue
            manifest = ingest(
                csv_path, output / label, symbol,
                offset_hours=-5, swap_mode="auto",
                license_status="PERSONAL_PRIVATE_ONLY_NOT_FOR_EDGE_DISTRIBUTION",
            )
            manifest["provider"] = "HistData.com"
            manifest["providerPeriod"] = label
            manifest["providerFetchMethod"] = "histdata-fetcher community client; sequential monthly request"
            (output / label / f"{symbol}_manifest.json").write_text(
                json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
            )
            summaries.append({
                "month": label, "status": "ingested",
                "tickCount": count, "candleCount": manifest["candleCount"],
                "output": str(output / label / manifest["dataFile"]),
                "manifest": str(output / label / f"{symbol}_manifest.json"),
                "missingMinuteCount": manifest["gaps"]["missingMinuteCount"],
            })
    return summaries


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--symbol", required=True, help="Instrument, e.g. EURUSD")
    parser.add_argument("--start-date", required=True, type=date.fromisoformat)
    parser.add_argument("--end-date", required=True, type=date.fromisoformat)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument(
        "--acknowledge-personal-private-use", action="store_true",
        help="Confirm this is solely personal/private research, not a shared or commercial EDGE data service",
    )
    args = parser.parse_args()
    if not args.acknowledge_personal_private_use:
        parser.error("HistData adapter is private-research only; pass --acknowledge-personal-private-use")
    if args.start_date > args.end_date:
        parser.error("--start-date must not be after --end-date")
    symbol = args.symbol.upper().replace("/", "")
    if not symbol.isalnum():
        parser.error("--symbol must contain only letters and numbers")
    try:
        summaries = fetch_range(symbol, args.start_date, args.end_date, args.output)
    except Exception as exc:
        print(f"HistData fetch failed: {exc}", file=sys.stderr)
        return 1
    print(json.dumps({"provider": "HistData.com", "symbol": symbol, "months": summaries}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
