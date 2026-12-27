#!/usr/bin/env python3
"""Provider-neutral first-stage historical tick ingestion for YEMZY EDGE.

Reads HistData Generic ASCII tick CSV and writes compressed UTC 1-minute
Bid/Ask candles plus a manifest. It never fills missing minutes.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import math
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Iterable

FORMAT = "%Y%m%d %H%M%S"


def parse_timestamp(raw: str, offset_hours: float) -> int:
    raw = raw.strip()
    # HistData timestamp: YYYYMMDD HHMMSSmmm (milliseconds are optional).
    if len(raw) < 15:
        raise ValueError("timestamp must contain YYYYMMDD HHMMSSmmm")
    base = datetime.strptime(raw[:15], "%Y%m%d %H%M%S")
    millis = int(raw[15:18].ljust(3, "0")) if len(raw) > 15 else 0
    local = base.replace(microsecond=millis * 1000)
    utc = (local - timedelta(hours=offset_hours)).replace(tzinfo=timezone.utc)
    return int(utc.timestamp() * 1000)


def iter_ticks(path: Path, offset_hours: float) -> Iterable[tuple[int, float, float]]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.reader(handle)
        for line_number, row in enumerate(reader, 1):
            if not row or all(not cell.strip() for cell in row):
                continue
            if len(row) < 3:
                raise ValueError(f"line {line_number}: expected timestamp,bid,ask[,volume]")
            try:
                timestamp = parse_timestamp(row[0], offset_hours)
                first, second = float(row[1]), float(row[2])
            except (ValueError, OverflowError) as exc:
                raise ValueError(f"line {line_number}: invalid tick: {exc}") from exc
            if not (math.isfinite(first) and math.isfinite(second) and first > 0 and second > 0):
                continue
            yield timestamp, first, second


def aggregate_ticks(ticks: Iterable[tuple[int, float, float]], swap_mode: str):
    rows = list(ticks)
    if not rows:
        raise ValueError("No valid ticks found in input file")
    if swap_mode == "always":
        swapped = True
    elif swap_mode == "never":
        swapped = False
    else:
        # HistData's older archives may have quote columns reversed. This
        # heuristic is recorded in the manifest and can be overridden.
        swapped = sum(1 for _, a, b in rows if a > b) > len(rows) / 2

    unique = {}
    for timestamp, first, second in rows:
        bid, ask = (second, first) if swapped else (first, second)
        if ask < bid:
            continue
        key = (timestamp, bid, ask)
        unique[key] = (timestamp, bid, ask)

    ordered = sorted(unique.values(), key=lambda item: item[0])
    candles: dict[int, dict] = {}
    for timestamp, bid, ask in ordered:
        minute = timestamp // 60000 * 60000
        candle = candles.get(minute)
        if candle is None:
            candles[minute] = {
                "time": minute // 1000,
                "bidOpen": bid, "bidHigh": bid, "bidLow": bid, "bidClose": bid,
                "askOpen": ask, "askHigh": ask, "askLow": ask, "askClose": ask,
                "ticks": 1,
            }
        else:
            candle["bidHigh"] = max(candle["bidHigh"], bid)
            candle["bidLow"] = min(candle["bidLow"], bid)
            candle["bidClose"] = bid
            candle["askHigh"] = max(candle["askHigh"], ask)
            candle["askLow"] = min(candle["askLow"], ask)
            candle["askClose"] = ask
            candle["ticks"] += 1
    return [candles[key] for key in sorted(candles)], len(rows), len(unique), swapped


def build_gap_report(candles: list[dict]) -> dict:
    gaps = []
    largest = 0
    for previous, current in zip(candles, candles[1:]):
        missing = (current["time"] - previous["time"]) // 60 - 1
        if missing > 0:
            largest = max(largest, missing)
            if len(gaps) < 100:
                gaps.append({
                    "afterUtc": datetime.fromtimestamp(previous["time"], timezone.utc).isoformat(),
                    "beforeUtc": datetime.fromtimestamp(current["time"], timezone.utc).isoformat(),
                    "missingMinutes": missing,
                })
    return {"gapCount": sum(1 for a, b in zip(candles, candles[1:]) if b["time"] - a["time"] > 60),
            "missingMinuteCount": sum(max(0, (b["time"] - a["time"]) // 60 - 1) for a, b in zip(candles, candles[1:])),
            "largestGapMinutes": largest, "sampleGaps": gaps, "sampleLimit": 100}


def ingest(input_path: Path, output_dir: Path, symbol: str, offset_hours: float = -5,
           swap_mode: str = "auto", license_status: str = "UNVERIFIED_DO_NOT_REDISTRIBUTE") -> dict:
    candles, input_rows, unique_ticks, swapped = aggregate_ticks(iter_ticks(input_path, offset_hours), swap_mode)
    output_dir.mkdir(parents=True, exist_ok=True)
    symbol = symbol.upper().replace("/", "")
    if not symbol.isalnum():
        raise ValueError("symbol must contain only letters and numbers (e.g. EURUSD)")
    data_path = output_dir / f"{symbol}_1m_bid-ask.jsonl.gz"
    with gzip.open(data_path, "wt", encoding="utf-8", newline="\n") as handle:
        for candle in candles:
            handle.write(json.dumps(candle, separators=(",", ":"), allow_nan=False) + "\n")

    first, last = candles[0]["time"], candles[-1]["time"]
    digest = hashlib.sha256(data_path.read_bytes()).hexdigest()
    manifest = {
        "schemaVersion": 1, "symbol": symbol, "timeframe": "1m",
        "sourceFile": input_path.name,
        "sourceFormat": "HistData Generic ASCII tick CSV",
        "sourceLicenseStatus": license_status,
        "timestampConvention": f"fixed UTC{offset_hours:+g} source time converted to UTC",
        "quoteColumnsSwapped": swapped, "swapMode": swap_mode,
        "inputRows": input_rows, "uniqueTicks": unique_ticks,
        "duplicateOrInvalidRows": max(0, input_rows - unique_ticks),
        "candleCount": len(candles),
        "firstUtc": datetime.fromtimestamp(first, timezone.utc).isoformat(),
        "lastUtc": datetime.fromtimestamp(last, timezone.utc).isoformat(),
        "sha256Gzip": digest, "dataFile": data_path.name,
        "gaps": build_gap_report(candles),
        "missingCandlesSynthesised": 0,
        "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
    }
    manifest_path = output_dir / f"{symbol}_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path, help="HistData Generic ASCII tick CSV")
    parser.add_argument("--output", required=True, type=Path, help="Output directory")
    parser.add_argument("--symbol", required=True, help="Instrument, e.g. EURUSD")
    parser.add_argument("--timezone-offset-hours", type=float, default=-5,
                        help="Fixed source UTC offset; HistData default is -5 (no DST)")
    parser.add_argument("--swap-columns", choices=("auto", "never", "always"), default="auto")
    args = parser.parse_args()
    manifest = ingest(args.input, args.output, args.symbol, args.timezone_offset_hours, args.swap_columns)
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
