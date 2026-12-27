# YEMZY EDGE Historical Data Engine

Stage 1 ingests historical tick files into compressed UTC 1-minute Bid/Ask candles with a coverage manifest.

## Local file ingestion

```bash
python3 tools/historical_data/ingest_histdata.py \
  --input DAT_ASCII_EURUSD_T_200005.csv \
  --output ./edge-historical-output \
  --symbol EURUSD
```

## HistData automatic downloader (private research only)

An optional adapter uses the community-maintained `histdata-fetcher` client to request monthly tick batches sequentially, then sends each batch through the same validator and candle builder.

```bash
python3 -m pip install histdata-fetcher
python3 tools/historical_data/fetch_histdata.py \
  --symbol EURUSD \
  --start-date 2000-05-01 \
  --end-date 2000-05-31 \
  --output ./private-edge-research \
  --acknowledge-personal-private-use
```

**Important:** this downloader is deliberately restricted to personal/private research. HistData's published material is offered for traders' own testing, and the community fetcher's documentation describes personal/educational use with redistribution restrictions. Do not put these downloads in a shared EDGE dataset, cloud bucket, public artifact, or user-facing API. Do not use the adapter for commercial/public delivery unless HistData gives written permission covering automated acquisition, commercial product use, storage, and redistribution. The script has no publishing/upload function.

The client scrapes HistData's website flow rather than using an official API. It downloads one month at a time with one worker to limit load. Website changes may break it. See [histdata-fetcher](https://github.com/Njenjo/histdata-fetcher) and [HistData's download page](https://www.histdata.com/download-free-forex-data/).

## Data guarantees and limits

- HistData fixed UTC-05:00 timestamps are converted to UTC (no DST).
- Legacy reversed quote columns are detected and recorded.
- Bid and Ask OHLC are kept separately.
- Identical timestamp/quote ticks are deduplicated.
- Missing minutes are reported; no candles are fabricated.
- Forex volume is not supplied as meaningful traded volume by this source.
- Each output manifest records the provider rights status and data checksum.

## Shared EDGE provider gate

The HistData adapter is **not an approved shared-data provider**. The shared catalogue/storage pipeline must reject this source until written permission is recorded. A free download or MIT-licensed downloader code does not grant rights to redistribute the underlying market data.
