# YEMZY EDGE Historical Data Engine (Stage 1)

This is the first provider-independent ingestion pipeline. It converts a permitted local historical source file into compressed, UTC-aligned 1-minute Bid/Ask candles and a coverage manifest.

## Current input adapter

- HistData Generic ASCII tick CSV: timestamp, quote column 1, quote column 2, volume.
- HistData's fixed UTC-05:00 timestamp convention is the default (no daylight-saving adjustment).
- Older archives can have reversed quote columns. The default majority heuristic is recorded in the manifest and can be overridden.
- Identical timestamp/quote ticks are deduplicated.
- Invalid/non-positive quotes and crossed quotes are excluded.
- Candles preserve Bid and Ask OHLC separately.
- Missing minutes are reported; **no candles are fabricated**.

## Run locally

```bash
python3 tools/historical_data/ingest_histdata.py \
  --input DAT_ASCII_EURUSD_T_200005.csv \
  --output ./edge-historical-output \
  --symbol EURUSD
```

Override quote handling if the archive's column order is known:

```bash
python3 tools/historical_data/ingest_histdata.py --input ticks.csv --output ./out --symbol EURUSD --swap-columns never
```

Output:
- `SYMBOL_1m_bid-ask.jsonl.gz`: one genuine 1-minute candle per minute containing ticks.
- `SYMBOL_manifest.json`: date coverage, tick/candle counts, duplicate count, source convention, SHA-256, quote normalisation and gap report.

## Data rights and publication gate

The manifest deliberately labels source rights as `UNVERIFIED_DO_NOT_REDISTRIBUTE`. This pipeline is for local ingestion/testing only until the source's current terms or written permission explicitly allow central storage and delivery to EDGE users. A free download is not, by itself, redistribution permission.

## Current limits / next integration

This milestone is a local-file ingestion engine. It does not yet fetch from providers, upload to object storage, publish shared datasets, or schedule downloads. Those adapters are intentionally gated on verified data rights and an approved storage destination. The next stages are a licensed source adapter, private object storage uploader, catalogue API, and coverage-aware Backtesting data loader.
