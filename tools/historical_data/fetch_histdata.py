#!/usr/bin/env python3
"""Fetch HistData ticks for multiple symbols, month-by-month, for private research only.

This adapter has no upload or publishing path. It resumes completed months from
local manifests and processes one symbol/month at a time to limit resource use.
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

# Earliest months listed per instrument in the HistData community downloader
# configuration (last checked: 2026-06). These are starting targets, not a
# guarantee that every monthly archive is currently downloadable.
FIRST_AVAILABLE_MONTH = {
    "EURUSD": "2000-05", "EURCHF": "2002-03", "EURGBP": "2002-03",
    "EURJPY": "2002-03", "EURAUD": "2002-08", "USDCAD": "2000-06",
    "USDCHF": "2000-05", "USDJPY": "2000-05", "USDMXN": "2010-11",
    "GBPCHF": "2002-08", "GBPJPY": "2002-05", "GBPUSD": "2000-05",
    "AUDJPY": "2002-08", "AUDUSD": "2000-06", "CHFJPY": "2002-08",
    "NZDJPY": "2006-09", "NZDUSD": "2005-08", "XAUUSD": "2009-03",
    "EURCAD": "2007-03", "AUDCAD": "2007-07", "CADJPY": "2007-03",
    "EURNZD": "2008-03", "GRXEUR": "2010-11", "NZDCAD": "2008-03",
    "SGDJPY": "2008-08", "USDHKD": "2008-08", "USDNOK": "2008-08",
    "USDTRY": "2010-11", "XAUAUD": "2009-05", "AUDCHF": "2008-03",
    "AUXAUD": "2010-11", "EURHUF": "2010-11", "EURPLN": "2010-11",
    "FRXEUR": "2010-11", "HKXHKD": "2010-11", "NZDCHF": "2008-03",
    "SPXUSD": "2010-11", "USDHUF": "2010-11", "USDPLN": "2010-11",
    "USDZAR": "2010-11", "XAUCHF": "2009-05", "ZARJPY": "2010-11",
    "BCOUSD": "2010-11", "ETXEUR": "2010-11", "CADCHF": "2008-03",
    "EURDKK": "2008-08", "EURNOK": "2008-08", "EURTRY": "2010-11",
    "GBPCAD": "2007-09", "NSXUSD": "2010-11", "UKXGBP": "2010-11",
    "USDDKK": "2008-08", "USDSGD": "2008-08", "XAGUSD": "2009-05",
    "XAUGBP": "2009-05", "EURCZK": "2010-11", "EURSEK": "2008-08",
    "GBPAUD": "2007-09", "GBPNZD": "2008-03", "JPXJPY": "2010-11",
    "UDXUSD": "2010-11", "USDCZK": "2010-08", "USDSEK": "2008-08",
    "WTIUSD": "2010-11", "XAUEUR": "2009-05", "AUDNZD": "2007-09",
}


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
            stamp_text = stamp.strftime("%Y%m%d %H%M%S") + f"{stamp.microsecond // 1000:03d}"
            handle.write(f"{stamp_text},{float(row.bid):.10g},{float(row.ask):.10g},0\n")
            count += 1
    return count


def completed_month(output: Path, symbol: str, label: str) -> dict | None:
    folder = output / symbol / label
    manifest_path = folder / f"{symbol}_manifest.json"
    if not manifest_path.is_file():
        return None
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        data_path = folder / str(manifest.get("dataFile", ""))
        if (
            manifest.get("symbol") == symbol
            and manifest.get("providerPeriod") == label
            and manifest.get("sourceLicenseStatus") == "PERSONAL_PRIVATE_ONLY_NOT_FOR_EDGE_DISTRIBUTION"
            and manifest.get("coverage", {}).get("status") == "complete"
            and data_path.is_file()
            and data_path.stat().st_size > 0
        ):
            return {
                "month": label, "status": "already_complete",
                "tickCount": manifest.get("inputRows"),
                "candleCount": manifest.get("candleCount"),
                "output": str(data_path),
                "manifest": str(manifest_path),
            }
    except (OSError, ValueError, TypeError):
        return None
    return None


def assess_month_coverage(timestamps: Iterable, start: date, end: date) -> dict:
    """Check calendar coverage without expecting candles during weekends/closures.

    HistData FX archives are tick-based. We therefore assess which weekdays
    contain ticks, rather than demanding one candle for every clock minute.
    A boundary allowance of one weekday accommodates a single market holiday.
    """
    observed_dates = set()
    for stamp in timestamps:
        if hasattr(stamp, "to_pydatetime"):
            stamp = stamp.to_pydatetime()
        if not isinstance(stamp, datetime):
            raise ValueError("provider returned a non-datetime tick timestamp")
        observed_dates.add(stamp.date())

    weekdays = []
    cursor = start
    while cursor <= end:
        if cursor.weekday() < 5:
            weekdays.append(cursor)
        cursor += __import__("datetime").timedelta(days=1)

    covered = [day for day in weekdays if day in observed_dates]
    first_observed = min(observed_dates) if observed_dates else None
    last_observed = max(observed_dates) if observed_dates else None
    if not weekdays or not covered:
        return {
            "status": "incomplete", "reason": "no_ticks_on_expected_weekdays",
            "firstObservedDate": first_observed.isoformat() if first_observed else None,
            "lastObservedDate": last_observed.isoformat() if last_observed else None,
            "expectedWeekdays": len(weekdays), "coveredWeekdays": len(covered),
            "weekdayCoverageRatio": 0.0,
        }

    first_index = weekdays.index(covered[0])
    last_index = len(weekdays) - 1 - weekdays.index(covered[-1])
    ratio = len(covered) / len(weekdays)
    complete = ratio >= 0.80 and first_index <= 1 and last_index <= 1
    reasons = []
    if ratio < 0.80:
        reasons.append("weekday_coverage_below_80_percent")
    if first_index > 1:
        reasons.append("missing_month_start_coverage")
    if last_index > 1:
        reasons.append("missing_month_end_coverage")
    return {
        "status": "complete" if complete else "incomplete",
        "reason": None if complete else ",".join(reasons),
        "firstObservedDate": first_observed.isoformat() if first_observed else None,
        "lastObservedDate": last_observed.isoformat() if last_observed else None,
        "expectedWeekdays": len(weekdays), "coveredWeekdays": len(covered),
        "weekdayCoverageRatio": round(ratio, 4),
        "missingWeekdays": [day.isoformat() for day in weekdays if day not in observed_dates],
    }


def fetch_range(symbol: str, start: date, end: date, output: Path, resume: bool = True) -> list[dict]:
    try:
        from histdata_fetcher import fetch_data
    except ImportError as exc:
        raise RuntimeError("Install the optional client first: python -m pip install histdata-fetcher") from exc

    summaries = []
    for month_start, month_end in month_ranges(start, end):
        label = f"{month_start:%Y-%m}"
        if resume:
            prior = completed_month(output, symbol, label)
            if prior:
                print(f"Skipping completed {symbol} {label}", flush=True)
                summaries.append(prior)
                continue

        print(f"Fetching {symbol} {label} (one request worker)...", flush=True)
        result = None
        coverage = None
        fetch_errors = []
        # A valid but truncated provider archive can still be non-empty. Retry
        # the monthly request twice before preserving it as explicitly partial.
        for attempt in range(1, 4):
            try:
                result = fetch_data(
                    pair=symbol,
                    start_date=month_start.isoformat(),
                    end_date=month_end.isoformat(),
                    timeframe="tick",
                    output_format=None,
                    max_workers=1,
                )
                if not result.ok:
                    fetch_errors.extend(str(item) for item in result.failed_periods)
                    break
                coverage = assess_month_coverage(
                    result.data["datetime"].tolist(), month_start, month_end
                )
                if coverage["status"] == "complete":
                    break
                print(
                    f"Partial coverage for {symbol} {label} on attempt {attempt}/3: "
                    f"{coverage['firstObservedDate']} to {coverage['lastObservedDate']}; "
                    f"{coverage['coveredWeekdays']}/{coverage['expectedWeekdays']} weekdays",
                    file=sys.stderr, flush=True,
                )
                if attempt < 3:
                    import time
                    time.sleep(5 * attempt)
            except Exception as exc:
                fetch_errors.append(str(exc))
                if attempt == 3:
                    result = None
                    break
                import time
                time.sleep(5 * attempt)

        if result is None or not result.ok:
            summaries.append({
                "month": label, "status": "unavailable",
                "failedPeriods": fetch_errors,
            })
            continue

        with tempfile.TemporaryDirectory(prefix="yemzy-edge-histdata-") as temp:
            csv_path = Path(temp) / f"DAT_ASCII_{symbol}_T_{month_start:%Y%m}.csv"
            count = write_ticks_csv(result.data.itertuples(index=False), csv_path)
            if count == 0:
                summaries.append({"month": label, "status": "empty", "tickCount": 0})
                continue
            month_output = output / symbol / label
            manifest = ingest(
                csv_path, month_output, symbol,
                offset_hours=-5, swap_mode="auto",
                license_status="PERSONAL_PRIVATE_ONLY_NOT_FOR_EDGE_DISTRIBUTION",
            )
            manifest["provider"] = "HistData.com"
            manifest["providerPeriod"] = label
            manifest["providerFetchMethod"] = "histdata-fetcher community client; sequential monthly request"
            manifest["coverage"] = coverage or {"status": "incomplete", "reason": "coverage_not_assessed"}
            status = "ingested" if manifest["coverage"]["status"] == "complete" else "partial"
            (month_output / f"{symbol}_manifest.json").write_text(
                json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
            )
            summaries.append({
                "month": label, "status": status,
                "coverage": manifest["coverage"],
                "tickCount": count, "candleCount": manifest["candleCount"],
                "output": str(month_output / manifest["dataFile"]),
                "manifest": str(month_output / f"{symbol}_manifest.json"),
                "missingMinuteCount": manifest["gaps"]["missingMinuteCount"],
                "retryErrors": fetch_errors,
            })
    return summaries


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--symbol", help="One instrument, e.g. EURUSD (legacy option)")
    parser.add_argument("--symbols", help="Comma-separated instruments, e.g. EURUSD,GBPUSD,USDJPY")
    parser.add_argument("--start-date", type=date.fromisoformat, help="Optional override; otherwise each instrument uses its listed first month")
    parser.add_argument("--end-date", required=True, type=date.fromisoformat)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--no-resume", action="store_true", help="Re-fetch even if a month is already complete")
    parser.add_argument(
        "--acknowledge-personal-private-use", action="store_true",
        help="Confirm this is solely personal/private research, not a shared or commercial EDGE data service",
    )
    args = parser.parse_args()
    if not args.acknowledge_personal_private_use:
        parser.error("HistData adapter is private-research only; pass --acknowledge-personal-private-use")
    if args.start_date and args.start_date > args.end_date:
        parser.error("--start-date must not be after --end-date")
    raw_symbols = args.symbols or args.symbol
    if not raw_symbols:
        parser.error("provide --symbols or --symbol")
    symbols = list(dict.fromkeys(part.strip().upper().replace("/", "") for part in raw_symbols.split(",") if part.strip()))
    if not symbols or any(not symbol.isalnum() for symbol in symbols):
        parser.error("symbols must contain only letters and numbers (e.g. EURUSD,GBPUSD)")
    unknown = [symbol for symbol in symbols if symbol not in FIRST_AVAILABLE_MONTH]
    if unknown and not args.start_date:
        parser.error("No first-month metadata for: " + ", ".join(unknown) + "; supply --start-date to override")
    all_results = {}
    failed = False
    for symbol in symbols:
        symbol_start = args.start_date or date.fromisoformat(FIRST_AVAILABLE_MONTH[symbol] + "-01")
        summaries = fetch_range(symbol, symbol_start, args.end_date, args.output, resume=not args.no_resume)
        all_results[symbol] = summaries
        if any(item["status"] in ("failed", "unavailable", "partial") for item in summaries):
            failed = True
    report = {"provider": "HistData.com", "mode": "personal-private-only", "startDateMode": "per-instrument earliest-month list" if not args.start_date else "manual override", "endDate": args.end_date.isoformat(), "symbols": all_results}
    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / "download_report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
