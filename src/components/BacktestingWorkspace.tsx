import { useCallback, useEffect, useRef, useState } from "react";
import { CandlestickSeries, ColorType, createChart, type IChartApi, type UTCTimestamp } from "lightweight-charts";
import "./BacktestingWorkspace.css";

type Candle = { time: number; open: number; high: number; low: number; close: number; askOpen?: number; askHigh?: number; askLow?: number; askClose?: number; volume: number };
type Dataset = { id: string; symbol: string; source: string; licenseStatus?: string; count: number; firstTime: number; lastTime: number; importedAt: number };
type SimTrade = { id: string; side: "long" | "short"; entryTime: number; entry: number; stop: number; target: number; exitTime?: number; exit?: number; result?: "win" | "loss"; pnl?: number };
const DB_NAME = "yemzy-edge-backtesting";
const DB_VERSION = 3;
const MAX_IN_MEMORY_CANDLES = 300000;
const SESSION_KEY = "yemzy-edge-backtest-session-v1";
const FX_PAIR_GROUPS: Record<string, string[]> = {"Major pairs":["EUR/USD","GBP/USD","USD/JPY","USD/CHF","USD/CAD","AUD/USD","NZD/USD"],"Minor pairs":["EUR/GBP","EUR/JPY","EUR/CHF","EUR/CAD","EUR/AUD","EUR/NZD","GBP/JPY","GBP/CHF","GBP/CAD","GBP/AUD","GBP/NZD","AUD/JPY","AUD/CHF","AUD/CAD","AUD/NZD","NZD/JPY","NZD/CHF","NZD/CAD","CAD/JPY","CAD/CHF","CHF/JPY"],"European crosses":["EUR/PLN","EUR/HUF","EUR/CZK","EUR/SEK","EUR/NOK","EUR/DKK","EUR/TRY","GBP/PLN","GBP/SEK","GBP/NOK","GBP/TRY","CHF/PLN"],"Asia-Pacific":["USD/CNH","USD/SGD","USD/HKD","USD/KRW","USD/INR","USD/THB","USD/TWD","USD/IDR","USD/PHP","AUD/SGD","AUD/NZD","NZD/SGD","SGD/JPY","CNH/JPY"],"Emerging markets":["USD/MXN","USD/ZAR","USD/TRY","USD/BRL","USD/PLN","USD/HUF","USD/CZK","USD/SEK","USD/NOK","USD/DKK","USD/ILS","USD/SAR","USD/AED","USD/EGP","USD/NGN","USD/KES"]};
const FX_PAIRS = Object.values(FX_PAIR_GROUPS).flat();
const MARKET_INSTRUMENTS: Record<string, string[]> = { Forex: FX_PAIRS, Crypto: ["BTC/USDT","ETH/USDT","BNB/USDT","SOL/USDT","XRP/USDT","ADA/USDT","DOGE/USDT","AVAX/USDT"], Metals: ["XAU/USD","XAG/USD","XPT/USD","XPD/USD"], Indices: ["US100","US500","US30","GER40","UK100","JP225","AUS200"], Stocks: ["AAPL","MSFT","NVDA","TSLA","AMZN","GOOGL","META","NFLX"] };
type ChartDrawing = { id: string; kind: "trend" | "ray" | "horizontal" | "vertical" | "rectangle"; time1: number; price1: number; time2: number; price2: number; color: string; fill: string; lineWidth: number };


function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const transaction = request.transaction;
      if (!transaction) return;
      if (!db.objectStoreNames.contains("datasets")) db.createObjectStore("datasets", { keyPath: "id" });
      const candleStore = db.objectStoreNames.contains("candles")
        ? transaction.objectStore("candles")
        : db.createObjectStore("candles", { keyPath: "id" });
      if (!candleStore.indexNames.contains("datasetId")) candleStore.createIndex("datasetId", "datasetId", { unique: false });
      if (!candleStore.indexNames.contains("datasetTime")) candleStore.createIndex("datasetTime", ["datasetId", "time"], { unique: false });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open local historical-data storage."));
  });
}

function parseTimestamp(value: string): number {
  const trimmed = value.trim();
  if (/^\d{10,13}$/.test(trimmed)) {
    const numeric = Number(trimmed);
    return Math.floor(numeric > 9999999999 ? numeric / 1000 : numeric);
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return NaN;
  return Math.floor(parsed / 1000);
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') { current += '"'; i += 1; }
      else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      cells.push(current.trim()); current = "";
    } else current += char;
  }
  cells.push(current.trim());
  return cells;
}


function parseHistDataTimestamp(value: string): number {
  const match = /^(\d{8})\s+(\d{9})$/.exec(value.trim());
  if (!match) return NaN;
  const date = match[1], clock = match[2];
  const year = Number(date.slice(0, 4)), month = Number(date.slice(4, 6)), day = Number(date.slice(6, 8));
  const hour = Number(clock.slice(0, 2)), minute = Number(clock.slice(2, 4)), second = Number(clock.slice(4, 6)), ms = Number(clock.slice(6, 9));
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return NaN;
  return Math.floor(Date.UTC(year, month - 1, day, hour, minute, second, ms) / 1000) + 5 * 3600;
}

function parseHistDataTicks(raw: string): { candles: Candle[]; ticks: number; swappedLegacyColumns: boolean; rejected: number } {
  const rows = raw.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  const parsed: Array<{ time: number; first: number; second: number; volume: number }> = [];
  let rejected = 0, secondAboveFirst = 0;
  for (const line of rows) {
    const cells = parseCsvLine(line, ",");
    if (cells.length !== 4) { rejected += 1; continue; }
    const time = parseHistDataTimestamp(cells[0]);
    const first = Number(cells[1]), second = Number(cells[2]), volume = Number(cells[3]) || 0;
    if (!Number.isFinite(time) || !Number.isFinite(first) || !Number.isFinite(second) || first <= 0 || second <= 0) { rejected += 1; continue; }
    if (second >= first) secondAboveFirst += 1;
    parsed.push({ time, first, second, volume });
  }
  if (parsed.length < 2) throw new Error("No valid HistData tick quotes found. Expected timestamp,bid,ask,volume rows.");
  const swappedLegacyColumns = secondAboveFirst < parsed.length / 2;
  const ticks = parsed.map((row) => ({ time: row.time, bid: swappedLegacyColumns ? row.second : row.first, ask: swappedLegacyColumns ? row.first : row.second, volume: row.volume }));
  const valid = ticks.filter((tick) => tick.ask >= tick.bid);
  if (valid.length < ticks.length * 0.99) throw new Error("Inconsistent Bid/Ask ordering detected. Import stopped to avoid misleading spreads.");
  const byMinute = new Map<number, Candle>();
  for (const tick of valid) {
    const bucket = Math.floor(tick.time / 60) * 60;
    const candle = byMinute.get(bucket);
    if (!candle) byMinute.set(bucket, { time: bucket, open: tick.bid, high: tick.bid, low: tick.bid, close: tick.bid, askOpen: tick.ask, askHigh: tick.ask, askLow: tick.ask, askClose: tick.ask, volume: tick.volume });
    else {
      candle.high = Math.max(candle.high, tick.bid); candle.low = Math.min(candle.low, tick.bid); candle.close = tick.bid;
      candle.askHigh = Math.max(candle.askHigh ?? tick.ask, tick.ask); candle.askLow = Math.min(candle.askLow ?? tick.ask, tick.ask);
      candle.askClose = tick.ask; candle.volume += tick.volume;
    }
  }
  return { candles: [...byMinute.values()].sort((a, b) => a.time - b.time), ticks: valid.length, swappedLegacyColumns, rejected };
}

function candleFromRow(row: string[], headers: string[]): Candle | null {
  const values = new Map(headers.map((header, index) => [header, row[index] ?? ""]));
  const pick = (...names: string[]) => {
    for (const name of names) {
      const value = values.get(name);
      if (value !== undefined && value !== "") return value;
    }
    return "";
  };
  const directTimestamp = pick("timestamp", "datetime", "gmt time", "local time");
  const timePart = pick("time");
  const datePart = pick("date");
  const timestamp = parseTimestamp(directTimestamp || (datePart && timePart ? datePart + " " + timePart : datePart || timePart));
  const open = Number(pick("open", "o"));
  const high = Number(pick("high", "h"));
  const low = Number(pick("low", "l"));
  const close = Number(pick("close", "c"));
  const volume = Number(pick("volume", "vol", "tick volume")) || 0;
  if (!Number.isFinite(timestamp) || ![open, high, low, close].every(Number.isFinite)) return null;
  if (Math.min(open, high, low, close) <= 0 || high < Math.max(open, close, low) || low > Math.min(open, close, high)) return null;
  return { time: timestamp, open, high, low, close, volume };
}

async function readImportText(file: File): Promise<string> {
  if (!file.name.toLowerCase().endsWith(".gz")) return file.text();
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser cannot open gzip datasets. Use a recent version of Chrome or Edge.");
  }
  const stream = file.stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

function parseEdgeJsonl(text: string): Candle[] {
  const parsed: Candle[] = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let row: Record<string, unknown>;
    try { row = JSON.parse(line) as Record<string, unknown>; }
    catch { throw new Error(`Invalid JSONL candle on line ${index + 1}.`); }
    const time = Number(row.time);
    const open = Number(row.bidOpen), high = Number(row.bidHigh);
    const low = Number(row.bidLow), close = Number(row.bidClose);
    const askOpen = Number(row.askOpen), askHigh = Number(row.askHigh);
    const askLow = Number(row.askLow), askClose = Number(row.askClose);
    if (![time, open, high, low, close, askOpen, askHigh, askLow, askClose].every(Number.isFinite) ||
        time <= 0 || Math.min(open, high, low, close, askOpen, askHigh, askLow, askClose) <= 0 ||
        high < Math.max(open, close, low) || low > Math.min(open, close, high) ||
        askHigh < Math.max(askOpen, askClose, askLow) || askLow > Math.min(askOpen, askClose, askHigh)) {
      throw new Error(`Invalid Bid/Ask OHLC values on JSONL line ${index + 1}.`);
    }
    parsed.push({ time, open, high, low, close, askOpen, askHigh, askLow, askClose, volume: 0 });
  }
  parsed.sort((a, b) => a.time - b.time);
  const unique = parsed.filter((candle, index) => index === 0 || candle.time !== parsed[index - 1].time);
  if (unique.length < 2) throw new Error("The compressed dataset needs at least two valid candles.");
  return unique;
}

function timeframeSeconds(value: string): number {
  const map: Record<string, number> = { "1m": 60, "5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "4h": 14400, "1D": 86400, "1W": 604800 };
  return map[value] || 0;
}

function aggregateCandles(source: Candle[], timeframe: string): Candle[] {
  const seconds = timeframeSeconds(timeframe);
  if (timeframe === "1m") return source;
  if (!seconds && timeframe !== "1M" && timeframe !== "1Y") return source;
  const buckets = new Map<number, Candle>();
  for (const candle of source) {
    const date = new Date(candle.time * 1000);
    const bucket = timeframe === "1M" ? Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000
      : timeframe === "1Y" ? Date.UTC(date.getUTCFullYear(), 0, 1) / 1000
      : timeframe === "1W" ? Math.floor((candle.time + 3 * 86400) / seconds) * seconds - 3 * 86400
      : Math.floor(candle.time / seconds) * seconds;
    const existing = buckets.get(bucket);
    if (!existing) buckets.set(bucket, { ...candle, time: bucket });
    else {
      existing.high = Math.max(existing.high, candle.high);
      existing.low = Math.min(existing.low, candle.low);
      existing.close = candle.close;
      if (candle.askHigh !== undefined) existing.askHigh = Math.max(existing.askHigh ?? candle.askHigh, candle.askHigh);
      if (candle.askLow !== undefined) existing.askLow = Math.min(existing.askLow ?? candle.askLow, candle.askLow);
      if (candle.askClose !== undefined) existing.askClose = candle.askClose;
      existing.volume += candle.volume;
    }
  }
  return [...buckets.values()].sort((a, b) => a.time - b.time);
}

function formatDate(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

export default function BacktestingWorkspace() {
  const chartHost = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<{ setData: (data: Array<{ time: UTCTimestamp; open: number; high: number; low: number; close: number }>) => void; update: (data: { time: UTCTimestamp; open: number; high: number; low: number; close: number }) => void } | null>(null);
  const lastRenderedCursor = useRef(-1);
  const candlesRef = useRef<Candle[]>([]);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [timeframe, setTimeframe] = useState("1m");
  const [marketType, setMarketType] = useState("Forex");
  const [selectedSymbol, setSelectedSymbol] = useState("EUR/USD");
  const [fxSearch, setFxSearch] = useState("");
  const [fxGroup, setFxGroup] = useState("Major pairs");
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [showWatchlist, setShowWatchlist] = useState(true);
  const [showDataLibrary, setShowDataLibrary] = useState(false);
  const [drawingTool, setDrawingTool] = useState<"cursor" | "trend" | "ray" | "horizontal" | "vertical" | "rectangle">("cursor");
  const [drawings, setDrawings] = useState<ChartDrawing[]>([]);
  const [pendingDrawing, setPendingDrawing] = useState<{time:number;price:number}|null>(null);
  const [drawingColor, setDrawingColor] = useState("#f4c76b");
  const [drawingFill, setDrawingFill] = useState("#f4c76b");
  const [drawingWidth, setDrawingWidth] = useState(2);
  const [selectedDrawingId, setSelectedDrawingId] = useState("");
  const [chartRevision, setChartRevision] = useState(0);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [status, setStatus] = useState("Import a HistData tick CSV, YEMZY EDGE .jsonl.gz dataset, or supported OHLC CSV to begin.");
  const [busy, setBusy] = useState(false);
  const [side, setSide] = useState<"long" | "short">("long");
  const [stopDistance, setStopDistance] = useState("0.0020");
  const [targetDistance, setTargetDistance] = useState("0.0040");
  const [trades, setTrades] = useState<SimTrade[]>([]);
  const [sessionName, setSessionName] = useState("My first backtest");
  const [savedMessage, setSavedMessage] = useState("");
  const selectedDataset = datasets.find((item) => item.id === selectedId);
  const current = candles[cursor];
  const completedTrades = trades.filter((trade) => trade.exit !== undefined);
  const wins = completedTrades.filter((trade) => trade.result === "win").length;
  const netR = completedTrades.reduce((sum, trade) => sum + (trade.pnl || 0), 0);

  const refreshDatasets = useCallback(async () => {
    const db = await openDatabase();
    const all = await new Promise<Dataset[]>((resolve, reject) => {
      const request = db.transaction("datasets", "readonly").objectStore("datasets").getAll();
      request.onsuccess = () => resolve(request.result as Dataset[]);
      request.onerror = () => reject(request.error);
    });
    db.close();
    setDatasets(all.sort((a, b) => b.importedAt - a.importedAt));
    if (!selectedId && all[0]) setSelectedId(all[0].id);
  }, [selectedId]);

  useEffect(() => { refreshDatasets().catch((error) => setStatus(error instanceof Error ? error.message : "Could not load local datasets.")); }, [refreshDatasets]);

  useEffect(() => {
    if (!selectedId) { setCandles([]); setCursor(0); return; }
    let cancelled = false;
    setBusy(true);
    setPlaying(false);
    (async () => {
      const db = await openDatabase();
      const records = await new Promise<Candle[]>((resolve, reject) => {
        const request = db.transaction("candles", "readonly").objectStore("candles").index("datasetId").getAll(IDBKeyRange.only(selectedId), MAX_IN_MEMORY_CANDLES);
        request.onsuccess = () => resolve((request.result as Array<Candle & { id: string; datasetId: string }>).map(({ time, open, high, low, close, askOpen, askHigh, askLow, askClose, volume }) => ({ time, open, high, low, close, askOpen, askHigh, askLow, askClose, volume })));
        request.onerror = () => reject(request.error);
      });
      db.close();
      if (cancelled) return;
      const fromTime = dateFrom ? Math.floor(new Date(`${dateFrom}T00:00:00Z`).getTime() / 1000) : -Infinity;
      const toTime = dateTo ? Math.floor(new Date(`${dateTo}T23:59:59Z`).getTime() / 1000) : Infinity;
      const sorted = records.filter((candle) => candle.time >= fromTime && candle.time <= toTime).sort((a, b) => a.time - b.time);
      candlesRef.current = sorted;
      const framed = aggregateCandles(sorted, timeframe);
      setCandles(framed);
      setCursor(Math.min(100, Math.max(0, framed.length - 1)));
      setTrades([]);
      const metadata = datasets.find((item) => item.id === selectedId);
      setStatus(sorted.length < (metadata?.count || 0)
        ? `Loaded the first ${sorted.length.toLocaleString()} candles of ${(metadata?.count || 0).toLocaleString()}. Choose a smaller date range in a future data-window update for very large libraries.`
        : `Loaded ${sorted.length.toLocaleString()} genuine candles from local storage.`);
      setBusy(false);
    })().catch((error) => { if (!cancelled) { setBusy(false); setStatus(error instanceof Error ? error.message : "Could not load this dataset."); } });
    return () => { cancelled = true; };
  }, [selectedId, datasets, timeframe, dateFrom, dateTo]);

  useEffect(() => {
    if (!chartHost.current) return;
    const chart = createChart(chartHost.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "#111827" }, textColor: "#9ca3af", fontFamily: "Inter, sans-serif" },
      grid: { vertLines: { color: "rgba(148,163,184,.09)" }, horzLines: { color: "rgba(148,163,184,.09)" } },
      rightPriceScale: { borderColor: "rgba(148,163,184,.2)" },
      timeScale: { borderColor: "rgba(148,163,184,.2)", timeVisible: true, secondsVisible: false },
      crosshair: { vertLine: { color: "rgba(129,140,248,.5)" }, horzLine: { color: "rgba(129,140,248,.5)" } },
    });
    seriesRef.current = chart.addSeries(CandlestickSeries, {
      upColor: "#16a085", downColor: "#e05d6f", borderUpColor: "#16a085", borderDownColor: "#e05d6f",
      wickUpColor: "#16a085", wickDownColor: "#e05d6f",
    });
    chartRef.current = chart;
    const refreshDrawingCoordinates = () => setChartRevision((value) => value + 1);
    chart.timeScale().subscribeVisibleLogicalRangeChange(refreshDrawingCoordinates);
    chart.subscribeCrosshairMove(refreshDrawingCoordinates);
    const observer = new ResizeObserver(() => {
      chart.applyOptions({ width: chartHost.current?.clientWidth || 600 });
      refreshDrawingCoordinates();
    });
    observer.observe(chartHost.current);
    return () => {
      observer.disconnect();
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(refreshDrawingCoordinates);
      chart.unsubscribeCrosshairMove(refreshDrawingCoordinates);
      chart.remove(); chartRef.current = null; seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;
    if (cursor === lastRenderedCursor.current + 1 && cursor > 0 && candles[cursor]) {
      const candle = candles[cursor];
      series.update({ time: candle.time as UTCTimestamp, open: candle.open, high: candle.high, low: candle.low, close: candle.close });
    } else {
      series.setData(candles.slice(0, cursor + 1).map((candle) => ({
        time: candle.time as UTCTimestamp, open: candle.open, high: candle.high, low: candle.low, close: candle.close,
      })));
      chart.timeScale().fitContent();
    }
    lastRenderedCursor.current = cursor;
  }, [candles, cursor]);

  useEffect(() => {
    if (!playing || candles.length === 0) return;
    const delay = Math.max(35, 700 / speed);
    const timer = window.setInterval(() => {
      setCursor((index) => {
        if (index >= candles.length - 1) { setPlaying(false); return index; }
        return index + 1;
      });
    }, delay);
    return () => window.clearInterval(timer);
  }, [playing, speed, candles.length]);

  useEffect(() => {
    if (!candles.length || !trades.length) return;
    const replayTime = candles[cursor]?.time;
    if (replayTime === undefined) return;
    setTrades((previous) => previous.map((trade) => {
      if (replayTime <= trade.entryTime) return { ...trade, exit: undefined, exitTime: undefined, result: undefined, pnl: undefined };
      const firstHit = candles.find((bar) => {
        if (bar.time <= trade.entryTime || bar.time > replayTime) return false;
        const hi = trade.side === "long" ? bar.high : (bar.askHigh ?? bar.high);
        const lo = trade.side === "long" ? bar.low : (bar.askLow ?? bar.low);
        return trade.side === "long" ? lo <= trade.stop || hi >= trade.target : hi >= trade.stop || lo <= trade.target;
      });
      if (!firstHit) return { ...trade, exit: undefined, exitTime: undefined, result: undefined, pnl: undefined };
      const exitHigh = trade.side === "long" ? firstHit.high : (firstHit.askHigh ?? firstHit.high);
      const exitLow = trade.side === "long" ? firstHit.low : (firstHit.askLow ?? firstHit.low);
      const stopHit = trade.side === "long" ? exitLow <= trade.stop : exitHigh >= trade.stop;
      const exit = stopHit ? trade.stop : trade.target;
      const risk = Math.abs(trade.entry - trade.stop);
      const reward = trade.side === "long" ? exit - trade.entry : trade.entry - exit;
      return { ...trade, exit, exitTime: firstHit.time, result: reward >= 0 ? "win" : "loss", pnl: risk > 0 ? reward / risk : 0 };
    }));
  }, [cursor, candles]);

  const chartSize = { width: chartHost.current?.clientWidth || 1000, height: chartHost.current?.clientHeight || 500 };
  const drawingPixel = (drawing: ChartDrawing) => {
    const chart = chartRef.current;
    const series = seriesRef.current as (typeof seriesRef.current & { priceToCoordinate?: (price: number) => number | null }) | null;
    if (!chart || !series?.priceToCoordinate) return null;
    const x1 = drawing.kind === "horizontal" ? 0 : chart.timeScale().timeToCoordinate(drawing.time1 as UTCTimestamp);
    const x2 = drawing.kind === "horizontal" ? chartSize.width : chart.timeScale().timeToCoordinate(drawing.time2 as UTCTimestamp);
    const y1 = drawing.kind === "vertical" ? 0 : series.priceToCoordinate(drawing.price1);
    const y2 = drawing.kind === "vertical" ? chartSize.height : series.priceToCoordinate(drawing.price2);
    if (x1 === null || x2 === null || y1 === null || y2 === null) return null;
    return { x1, y1, x2, y2 };
  };
  void chartRevision;

  async function importCsv(file: File) {
    setBusy(true); setPlaying(false); setStatus("Reading and validating historical candles…");
    try {
      const text = await readImportText(file);
      const edgeJsonlMatch = /\.jsonl\.gz$/i.test(file.name);
      if (edgeJsonlMatch) {
        const data = parseEdgeJsonl(text);
        const inferred = file.name.match(/^([A-Z0-9]+)_1m_bid-ask\.jsonl\.gz$/i)?.[1] || selectedSymbol.replace("/", "");
        const symbol = inferred.length === 6 ? `${inferred.slice(0, 3)}/${inferred.slice(3)}` : inferred;
        const id = `${inferred}-${Date.now()}`;
        const metadata: Dataset = { id, symbol, source: "YEMZY EDGE compressed Bid/Ask JSONL · historical ingestion manifest required", licenseStatus: "LOCAL_FILE_ONLY", count: data.length, firstTime: data[0].time, lastTime: data[data.length - 1].time, importedAt: Date.now() };
        const db = await openDatabase();
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction(["datasets", "candles"], "readwrite");
          transaction.objectStore("datasets").put(metadata);
          const store = transaction.objectStore("candles");
          for (const candle of data) store.put({ ...candle, id: `${id}:${String(candle.time).padStart(12, "0")}`, datasetId: id });
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error || new Error("Could not save compressed historical candles."));
          transaction.onabort = () => reject(transaction.error || new Error("Compressed dataset import was interrupted."));
        });
        db.close();
        await refreshDatasets();
        setSelectedId(id); setSelectedSymbol(symbol); setMarketType("Forex");
        setDateFrom(new Date(data[0].time * 1000).toISOString().slice(0, 10));
        setDateTo(new Date(data[data.length - 1].time * 1000).toISOString().slice(0, 10));
        setTimeframe("1m");
        setStatus(`Imported ${data.length.toLocaleString()} compressed Bid/Ask candles from this file. It remains local to this device; check its manifest and data rights before any sharing.`);
        return;
      }
      const histDataMatch = /^DAT_ASCII_[A-Z0-9]+_T_/i.test(file.name);
      if (histDataMatch) {
        const parsedTicks = parseHistDataTicks(text);
        const data = parsedTicks.candles;
        if (data.length < 2) throw new Error("At least two minute candles are required for replay.");
        const pairCode = file.name.match(/^DAT_ASCII_([A-Z0-9]+)_T_/i)?.[1] || selectedSymbol.replace("/", "");
        const symbol = pairCode.length === 6 ? `${pairCode.slice(0,3)}/${pairCode.slice(3)}` : selectedSymbol;
        const id = `${pairCode}-${Date.now()}`;
        const metadata: Dataset = { id, symbol, source: `HistData Generic ASCII tick quotes · Bid/Ask · fixed EST (UTC−05:00)${parsedTicks.swappedLegacyColumns ? " · legacy columns normalized" : ""}`, count: data.length, firstTime: data[0].time, lastTime: data[data.length - 1].time, importedAt: Date.now() };
        const db = await openDatabase();
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction(["datasets", "candles"], "readwrite");
          transaction.objectStore("datasets").put(metadata);
          const store = transaction.objectStore("candles");
          for (const candle of data) store.put({ ...candle, id: `${id}:${String(candle.time).padStart(12, "0")}`, datasetId: id });
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error || new Error("Could not save HistData candles."));
          transaction.onabort = () => reject(transaction.error || new Error("HistData import was interrupted."));
        });
        db.close();
        await refreshDatasets();
        setSelectedId(id); setSelectedSymbol(symbol); setMarketType("Forex");
        setDateFrom(new Date(data[0].time * 1000).toISOString().slice(0, 10));
        setDateTo(new Date(data[data.length - 1].time * 1000).toISOString().slice(0, 10));
        setTimeframe("1m");
        setStatus(`Imported ${parsedTicks.ticks.toLocaleString()} Bid/Ask ticks into ${data.length.toLocaleString()} genuine 1-minute candles. ${parsedTicks.swappedLegacyColumns ? "Legacy quote columns were reversed and have been normalized. " : ""}${parsedTicks.rejected ? `${parsedTicks.rejected} invalid rows skipped. ` : ""}Missing minutes remain missing.`);
        return;
      }
      const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
      if (lines.length < 3) throw new Error("The CSV needs a header and at least two candle rows.");
      const firstLine = lines[0];
      const delimiter = [",", ";", "\t"].sort((a, b) => parseCsvLine(firstLine, b).length - parseCsvLine(firstLine, a).length)[0];
      const headers = parseCsvLine(firstLine, delimiter).map((value) => value.toLowerCase().replace(/[\s_-]+/g, " ").trim());
      if (!headers.some((header) => ["timestamp", "time", "datetime", "date"].includes(header)) ||
          !headers.some((header) => ["open", "o"].includes(header)) ||
          !headers.some((header) => ["high", "h"].includes(header)) ||
          !headers.some((header) => ["low", "l"].includes(header)) ||
          !headers.some((header) => ["close", "c"].includes(header))) {
        throw new Error("CSV headers must include timestamp (or date/time), open, high, low and close.");
      }
      const parsed: Candle[] = [];
      for (let i = 1; i < lines.length; i += 1) {
        const candle = candleFromRow(parseCsvLine(lines[i], delimiter), headers);
        if (candle) parsed.push(candle);
      }
      if (parsed.length < 2) throw new Error("No valid OHLC candles were found. Check the CSV columns and date format.");
      parsed.sort((a, b) => a.time - b.time);
      const unique = parsed.filter((candle, index) => index === 0 || candle.time !== parsed[index - 1].time);
      const filenameSymbol = selectedSymbol.trim().toUpperCase().replace(/[^A-Z0-9/._-]/g, "") || file.name.replace(/\.[^.]+$/, "").toUpperCase() || "IMPORTED";
      const id = `${filenameSymbol.replace(/\//g, "")}-${Date.now()}`;
      const metadata: Dataset = { id, symbol: filenameSymbol, source: "User-imported CSV (source not independently verified)", count: unique.length, firstTime: unique[0].time, lastTime: unique[unique.length - 1].time, importedAt: Date.now() };
      const db = await openDatabase();
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(["datasets", "candles"], "readwrite");
        transaction.objectStore("datasets").put(metadata);
        const store = transaction.objectStore("candles");
        for (const candle of unique) store.put({ ...candle, id: `${id}:${String(candle.time).padStart(12, "0")}`, datasetId: id });
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error || new Error("Could not save imported candles."));
        transaction.onabort = () => reject(transaction.error || new Error("Historical data import was interrupted."));
      });
      db.close();
      await refreshDatasets();
      setSelectedId(id);
      setDateFrom(new Date(unique[0].time * 1000).toISOString().slice(0, 10));
      setDateTo(new Date(unique[unique.length - 1].time * 1000).toISOString().slice(0, 10));
      setTimeframe("1m");
      setStatus(`Imported ${unique.length.toLocaleString()} candles. Data is stored on this device only.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Historical data import failed.");
    } finally { setBusy(false); }
  }

  function addTrade() {
    if (!current) return;
    const stopGap = Number(stopDistance);
    const targetGap = Number(targetDistance);
    if (!Number.isFinite(stopGap) || !Number.isFinite(targetGap) || stopGap <= 0 || targetGap <= 0) {
      setStatus("Enter positive stop-loss and take-profit distances in price units."); return;
    }
    const entry = side === "long" ? (current.askClose ?? current.close) : current.close;
    const direction = side === "long" ? 1 : -1;
    setTrades((previous) => [...previous, {
      id: `trade-${Date.now()}`, side, entryTime: current.time, entry,
      stop: entry - direction * stopGap, target: entry + direction * targetGap,
    }]);
    setStatus(`${side.toUpperCase()} simulated at ${entry}. Future candles remain hidden until replay advances.`);
  }

  function saveSession() {
    if (!selectedId) return;
    const payload = { name: sessionName, datasetId: selectedId, timeframe, cursor, trades, savedAt: Date.now() };
    const key = `${SESSION_KEY}:${selectedId}`;
    const existing = JSON.parse(localStorage.getItem(key) || "[]") as Array<typeof payload>;
    localStorage.setItem(key, JSON.stringify([payload, ...existing.filter((item) => item.name !== sessionName)].slice(0, 30)));
    setSavedMessage("Session saved on this device.");
    window.setTimeout(() => setSavedMessage(""), 2600);
  }

  function stepBack() { setPlaying(false); setCursor((value) => Math.max(0, value - 1)); }
  function stepForward() { setPlaying(false); setCursor((value) => Math.min(candles.length - 1, value + 1)); }

  return (
    <section className="backtest-workspace">
      <div className={`backtest-heading ${workspaceOpen ? "backtest-heading-hidden" : ""}`}>
        <div><span className="section-kicker">HISTORICAL MARKET PRACTICE</span><h1>Backtesting</h1><p>Replay genuine historical candles, one bar at a time. No future candles are shown.</p></div>
        <span className="backtest-local-badge">LOCAL DATA · PRIVATE</span>
      </div>
      {!workspaceOpen && <div className="backtest-market-home">
        <div className="backtest-market-home-top"><div><span className="section-kicker">YEMZY EDGE · MARKETS</span><h2>Choose a market</h2><p>Select an instrument to open its dedicated chart workspace.</p></div><span className="backtest-local-badge">HISTORICAL REPLAY</span></div>
        <div className="backtest-market-controls">
          <div className="backtest-asset-tabs" role="tablist" aria-label="Market category">{Object.keys(MARKET_INSTRUMENTS).map((asset)=><button type="button" role="tab" aria-selected={marketType===asset} className={marketType===asset?"active":""} key={asset} onClick={()=>{setMarketType(asset);setFxSearch("");}}>{asset}</button>)}</div>
          <label className="backtest-market-search"><span>⌕</span><input aria-label="Search instruments" placeholder={`Search ${marketType.toLowerCase()} instruments…`} value={fxSearch} onChange={(event)=>setFxSearch(event.target.value.toUpperCase())}/></label>
          <div className="backtest-market-list-heading"><span>INSTRUMENT</span><span>HISTORICAL DATA</span><span></span></div>
          <div className="backtest-market-list">{(MARKET_INSTRUMENTS[marketType]||[]).filter((symbol)=>symbol.includes(fxSearch.replace(/\s/g,""))).map((symbol)=>{
            const item=datasets.find((dataset)=>dataset.symbol.toUpperCase()===symbol);
            return <button type="button" key={symbol} className="backtest-market-row" onClick={()=>{setSelectedSymbol(symbol);setSelectedId(item?.id||"");setDateFrom(item?new Date(item.firstTime*1000).toISOString().slice(0,10):"");setDateTo(item?new Date(item.lastTime*1000).toISOString().slice(0,10):"");setShowDataLibrary(false);setWorkspaceOpen(true);}}>
              <span className="backtest-market-instrument"><strong>{symbol}</strong><small>{marketType==="Forex"?symbol.replace("/"," / "):marketType==="Crypto"?"Crypto pair":marketType==="Metals"?"Precious metal":marketType==="Indices"?"Market index":"Equity"}</small></span>
              <span className={item?"backtest-history-available":"backtest-history-empty"}>{item?item.count.toLocaleString()+" candles available":"No local history"}</span>
              <span className="backtest-market-arrow">›</span>
            </button>;
          })}{(MARKET_INSTRUMENTS[marketType]||[]).filter((symbol)=>symbol.includes(fxSearch.replace(/\s/g,""))).length===0&&<div className="backtest-market-no-results">No instruments match your search.</div>}</div>
        </div>
        <div className="backtest-market-footer"><span>{(MARKET_INSTRUMENTS[marketType]||[]).length} listed {marketType.toLowerCase()} instruments · no live quotes</span><button type="button" onClick={()=>setShowDataLibrary(true)}>Historical data library & import</button></div>
      </div>}
      {showDataLibrary && <div className="backtest-data-panel">
        <div className="backtest-panel-heading"><div><strong>Historical data library</strong><span>Choose a market and instrument, then import its genuine OHLC history. Imported candles stay in this browser on this device.</span></div><label className="backtest-import-button">{busy ? "Processing…" : "＋ Import candles"}<input type="file" accept=".csv,text/csv,.txt,text/plain,.jsonl.gz,.gz" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void importCsv(file); event.currentTarget.value = ""; }} /></label></div>
        <div className="backtest-instrument-row"><label>Market<select value={marketType} onChange={(event) => { const next = event.target.value; setMarketType(next); setSelectedSymbol(next === "Forex" ? "EUR/USD" : next === "Crypto" ? "BTC/USDT" : next === "Metals" ? "XAU/USD" : next === "Indices" ? "US100" : "AAPL"); }}><option>Forex</option><option>Crypto</option><option>Metals</option><option>Indices</option><option>Stocks</option></select></label><label>Instrument<select value={selectedSymbol} onChange={(event) => setSelectedSymbol(event.target.value)}>{(marketType === "Forex" ? ["EUR/USD","GBP/USD","USD/JPY","GBP/JPY","AUD/USD","USD/CAD","NZD/USD","EUR/GBP","EUR/JPY"] : marketType === "Crypto" ? ["BTC/USDT","ETH/USDT","BNB/USDT","SOL/USDT","XRP/USDT","ADA/USDT"] : marketType === "Metals" ? ["XAU/USD","XAG/USD"] : marketType === "Indices" ? ["US100","US500","US30","GER40","UK100"] : ["AAPL","MSFT","NVDA","TSLA","AMZN","GOOGL"]).map((symbol) => <option key={symbol} value={symbol}>{symbol}</option>)}</select></label><span className="backtest-instrument-note">Instrument labels organise your imported datasets; actual availability depends on the historical source.</span></div>
        {datasets.length > 0 ? <div className="backtest-dataset-row"><label>Dataset<select value={selectedId} onChange={(event) => { const id = event.target.value; setSelectedId(id); const item = datasets.find((dataset) => dataset.id === id); setDateFrom(item ? new Date(item.firstTime * 1000).toISOString().slice(0, 10) : ""); setDateTo(item ? new Date(item.lastTime * 1000).toISOString().slice(0, 10) : ""); }}><option value="">Choose historical dataset</option>{datasets.map((item) => <option key={item.id} value={item.id}>{item.symbol} · {item.count.toLocaleString()} candles</option>)}</select></label><div className="backtest-coverage"><span>Available coverage</span><strong>{selectedDataset ? `${formatDate(selectedDataset.firstTime)} — ${formatDate(selectedDataset.lastTime)}` : "—"}</strong></div><label>From<input type="date" value={dateFrom} min={selectedDataset ? new Date(selectedDataset.firstTime * 1000).toISOString().slice(0, 10) : undefined} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} /></label><label>To<input type="date" value={dateTo} min={dateFrom || undefined} max={selectedDataset ? new Date(selectedDataset.lastTime * 1000).toISOString().slice(0, 10) : undefined} onChange={(event) => setDateTo(event.target.value)} /></label></div> : <div className="backtest-empty-data"><strong>Your historical library is empty.</strong><p>Import HistData tick CSV, a YEMZY EDGE compressed Bid/Ask .jsonl.gz dataset, or supported OHLC CSV. EDGE preserves missing periods and does not invent prices.</p></div>}
        <div className="backtest-library-actions"><button type="button" onClick={()=>setShowDataLibrary(false)}>Close library</button></div>
      </div>}
      {workspaceOpen && <div className="backtest-workspace-screen">
      <div className="backtest-workspace-topbar"><button type="button" onClick={()=>setWorkspaceOpen(false)}>← Markets</button><div><strong>{selectedSymbol}</strong><span>{selectedDataset?`${selectedDataset.count.toLocaleString()} local candles`:"No local historical data"}</span></div><button type="button" onClick={()=>setShowDataLibrary((value)=>!value)}>＋ Data</button><button type="button" onClick={()=>setShowWatchlist((value)=>!value)}>{showWatchlist?"Hide watchlist":"Show watchlist"}</button></div>
      <div className="backtest-chart-layout">
        {showWatchlist && <aside className="backtest-watchlist">
          <div className="backtest-watchlist-heading"><strong>FOREX MARKETS</strong><span>{FX_PAIRS.length} currency pairs · local data only</span></div>
          <input className="backtest-fx-search" aria-label="Search forex pairs" placeholder="⌕ Search pair (e.g. EUR/USD)" value={fxSearch} onChange={(event) => setFxSearch(event.target.value.toUpperCase())} />
          <div className="backtest-fx-groups">{Object.keys(FX_PAIR_GROUPS).map((group) => <button type="button" key={group} className={fxGroup === group ? "active" : ""} onClick={() => setFxGroup(group)}>{group}</button>)}</div>
          <div className="backtest-fx-list">{(fxSearch ? FX_PAIRS.filter((pair) => pair.includes(fxSearch.replace(/\s/g,""))) : FX_PAIR_GROUPS[fxGroup] || []).map((symbol) => {
            const item = datasets.find((dataset) => dataset.symbol.toUpperCase() === symbol);
            return <button type="button" key={symbol} className={selectedSymbol === symbol ? "backtest-watchlist-item active" : "backtest-watchlist-item"} onClick={() => { setSelectedSymbol(symbol); setMarketType("Forex"); setSelectedId(item?.id || ""); setDateFrom(item ? new Date(item.firstTime * 1000).toISOString().slice(0,10) : ""); setDateTo(item ? new Date(item.lastTime * 1000).toISOString().slice(0,10) : ""); }}>
              <strong>{symbol}</strong><span>{item ? item.count.toLocaleString()+" bars" : "No data"}</span>
            </button>;
          })}</div>
          <div className="backtest-fx-footnote">Selectable symbols only — not live quotes. Import licensed history to populate a chart.</div>
        </aside>}
        <div className="backtest-chart-tool-rail" aria-label="Drawing tools">
          {([["cursor","↖","Cursor"],["trend","／","Trend"],["ray","↗","Ray"],["horizontal","―","Horizontal"],["vertical","│","Vertical"],["rectangle","▭","Rectangle"]] as const).map(([tool,glyph,label])=><button type="button" key={tool} title={label} aria-label={label} className={drawingTool===tool?"active":""} onClick={()=>{setDrawingTool(tool);setPendingDrawing(null);}}>{glyph}</button>)}
        </div>
        <div className="backtest-chart-panel">
        <div className="backtest-chart-toolbar"><div><strong>{selectedDataset?.symbol || selectedSymbol}</strong><span>{timeframe} · {current ? formatDate(current.time) : "No replay loaded"}</span></div><div className="backtest-chart-tools"><div className="backtest-timeframe-chips" aria-label="Chart timeframe">{["1m","5m","15m","1h","4h","1D"].map((item) => <button type="button" key={item} className={timeframe === item ? "active" : ""} aria-pressed={timeframe === item} onClick={() => setTimeframe(item)}>{item}</button>)}</div><label>Timeframe<select value={timeframe} onChange={(event) => setTimeframe(event.target.value)}><option value="1m">1 minute</option><option value="5m">5 minutes</option><option value="15m">15 minutes</option><option value="30m">30 minutes</option><option value="1h">1 hour</option><option value="4h">4 hours</option><option value="1D">Daily</option><option value="1W">Weekly</option><option value="1M">Monthly</option><option value="1Y">Yearly</option></select></label><button type="button" className="backtest-expand-chart" onClick={() => { const target = chartHost.current?.parentElement; if (target && !document.fullscreenElement) void target.requestFullscreen?.(); else if (document.fullscreenElement) void document.exitFullscreen?.(); }} aria-label="Expand chart">⛶</button></div></div>
        <div className={`backtest-chart-canvas ${drawingTool === "cursor" ? "drawing-cursor" : "drawing-active"}`} ref={chartHost} onClick={(event) => {
          if (drawingTool === "cursor" || !chartHost.current || !chartRef.current || !seriesRef.current) return;
          const rect = chartHost.current.getBoundingClientRect();
          const x = event.clientX - rect.left;
          const y = event.clientY - rect.top;
          const rawTime = chartRef.current.timeScale().coordinateToTime(x);
          const price = (seriesRef.current as typeof seriesRef.current & { coordinateToPrice?: (coordinate: number) => number | null })?.coordinateToPrice?.(y);
          if (typeof rawTime !== "number" || price === null || price === undefined || !Number.isFinite(price)) return;
          const point = { time: rawTime, price };
          const makeDrawing = (kind: ChartDrawing["kind"], first: {time:number;price:number}, second: {time:number;price:number}): ChartDrawing => ({
            id: `${Date.now()}-${Math.random().toString(36).slice(2,7)}`, kind,
            time1: first.time, price1: first.price, time2: second.time, price2: second.price,
            color: drawingColor, fill: drawingFill, lineWidth: drawingWidth,
          });
          if (drawingTool === "horizontal" || drawingTool === "vertical") {
            const drawing = drawingTool === "horizontal"
              ? makeDrawing("horizontal", point, point)
              : makeDrawing("vertical", point, point);
            setDrawings((items) => [...items, drawing]); setSelectedDrawingId(drawing.id); return;
          }
          if (!pendingDrawing) { setPendingDrawing(point); return; }
          const drawing = makeDrawing(drawingTool, pendingDrawing, point);
          setDrawings((items) => [...items, drawing]);
          setSelectedDrawingId(drawing.id); setPendingDrawing(null); setDrawingTool("cursor");
        }}>
          {!candles.length && <div className="backtest-chart-empty">{busy ? "Loading historical candles…" : selectedDataset ? "No candles in this date range." : "No local history for this pair yet. Import historical data to populate the chart."}</div>}
          <svg className="backtest-drawing-layer" viewBox={`0 0 ${chartSize.width} ${chartSize.height}`} aria-label="Chart drawings">
            {drawings.map((drawing) => {
              const p = drawingPixel(drawing);
              if (!p) return null;
              const common = { stroke: drawing.color, strokeWidth: drawing.lineWidth, vectorEffect: "non-scaling-stroke" as const };
              if (drawing.kind === "horizontal") return <line key={drawing.id} x1={0} y1={p.y1} x2={chartSize.width} y2={p.y1} {...common} />;
              if (drawing.kind === "vertical") return <line key={drawing.id} x1={p.x1} y1={0} x2={p.x1} y2={chartSize.height} {...common} />;
              if (drawing.kind === "rectangle") return <rect key={drawing.id} x={Math.min(p.x1,p.x2)} y={Math.min(p.y1,p.y2)} width={Math.max(1,Math.abs(p.x2-p.x1))} height={Math.max(1,Math.abs(p.y2-p.y1))} stroke={drawing.color} strokeWidth={drawing.lineWidth} fill={drawing.fill} fillOpacity={0.18} vectorEffect="non-scaling-stroke" />;
              if (drawing.kind === "ray") {
                const endY = p.x2 === p.x1 ? p.y2 : p.y1 + ((p.y2-p.y1)/(p.x2-p.x1))*(chartSize.width-p.x1);
                return <line key={drawing.id} x1={p.x1} y1={p.y1} x2={chartSize.width} y2={endY} {...common} />;
              }
              return <line key={drawing.id} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} {...common} />;
            })}
            {pendingDrawing && <circle cx={chartRef.current?.timeScale().timeToCoordinate(pendingDrawing.time as UTCTimestamp) ?? 0} cy={(seriesRef.current as typeof seriesRef.current & {priceToCoordinate?:(price:number)=>number|null})?.priceToCoordinate?.(pendingDrawing.price) ?? 0} r="5" fill={drawingColor} stroke="#111827" strokeWidth="2" />}
          </svg>
        </div>
        <div className="backtest-chart-drawing-tools" aria-label="Drawing style and edit controls">
          <span>DRAW</span>
          {([["cursor","↖ Cursor"],["trend","／ Trend"],["ray","↗ Ray"],["horizontal","— Horizontal"],["vertical","│ Vertical"],["rectangle","▭ Rectangle"]] as const).map(([tool,label]) => <button key={tool} type="button" className={drawingTool===tool?"active":""} aria-pressed={drawingTool===tool} onClick={() => {setDrawingTool(tool);setPendingDrawing(null);}}>{label}</button>)}
          <label className="drawing-color-control">Line <input aria-label="Drawing line colour" type="color" value={drawingColor} onChange={(event) => setDrawingColor(event.target.value)} /></label>
          <label className="drawing-color-control">Fill <input aria-label="Rectangle fill colour" type="color" value={drawingFill} onChange={(event) => setDrawingFill(event.target.value)} /></label>
          <label className="drawing-width-control">Width <select aria-label="Drawing line width" value={drawingWidth} onChange={(event) => setDrawingWidth(Number(event.target.value))}><option value={1}>1px</option><option value={2}>2px</option><option value={3}>3px</option><option value={4}>4px</option></select></label>
          <button type="button" disabled={!selectedDrawingId} onClick={() => {setDrawings((items)=>items.filter((item)=>item.id!==selectedDrawingId));setSelectedDrawingId("");}}>Delete selected</button>
          <button type="button" disabled={!drawings.length} onClick={() => {setDrawings((items)=>items.slice(0,-1));setSelectedDrawingId("");}}>Undo</button>
          <button type="button" disabled={!drawings.length} onClick={() => {setDrawings([]);setSelectedDrawingId("");setPendingDrawing(null);}}>Clear all</button>
          <small>{drawingTool==="trend"||drawingTool==="ray"||drawingTool==="rectangle"?"Tap two chart points to place this drawing.":drawingTool==="horizontal"?"Tap once to place a price level.":drawingTool==="vertical"?"Tap once to place a time marker.":"Choose a tool, colour and width, then annotate the chart. Drawings are anchored to chart time and price."}</small>
        </div>
        <div className="backtest-replay-controls"><button type="button" onClick={() => { setPlaying(false); setCursor(0); }} disabled={!candles.length}>↺ Reset</button><button type="button" onClick={stepBack} disabled={!candles.length || cursor === 0}>◀ Step back</button><button type="button" className="backtest-play-button" onClick={() => setPlaying((value) => !value)} disabled={!candles.length || cursor >= candles.length - 1}>{playing ? "Ⅱ Pause" : "▶ Play"}</button><button type="button" onClick={stepForward} disabled={!candles.length || cursor >= candles.length - 1}>Step forward ▶</button><label>Speed<select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option><option value={5}>5×</option><option value={10}>10×</option></select></label></div>
        <div className="backtest-progress"><span>{candles.length ? `Candle ${(cursor + 1).toLocaleString()} of ${candles.length.toLocaleString()}` : "Waiting for data"}</span><input aria-label="Replay position" type="range" min="0" max={Math.max(0, candles.length - 1)} value={cursor} disabled={!candles.length} onChange={(event) => { setPlaying(false); setCursor(Number(event.target.value)); }} /><span>{candles.length ? `${Math.round(((cursor + 1) / candles.length) * 100)}%` : "0%"}</span></div>
        </div>
      </div>

      <div className="backtest-lower-grid">
        <div className="backtest-trade-panel"><div className="backtest-panel-heading"><div><strong>Simulated trade</strong><span>Buy entries use Ask and exits use Bid; sell entries use Bid and exits use Ask when Bid/Ask history is available.</span></div></div><div className="backtest-order-form"><div className="backtest-side-switch"><button type="button" className={side === "long" ? "active" : ""} onClick={() => setSide("long")}>Buy / Long</button><button type="button" className={side === "short" ? "active" : ""} onClick={() => setSide("short")}>Sell / Short</button></div><label>Stop-loss distance<input inputMode="decimal" value={stopDistance} onChange={(event) => setStopDistance(event.target.value)} /></label><label>Take-profit distance<input inputMode="decimal" value={targetDistance} onChange={(event) => setTargetDistance(event.target.value)} /></label><button type="button" className="backtest-open-trade" disabled={!current} onClick={addTrade}>Place simulated trade</button></div></div>
        <div className="backtest-stats-panel"><div className="backtest-panel-heading"><div><strong>Replay statistics</strong><span>Only completed simulated trades are counted.</span></div></div><div className="backtest-stat-grid"><div><span>Closed trades</span><strong>{completedTrades.length}</strong></div><div><span>Win rate</span><strong>{completedTrades.length ? `${Math.round((wins / completedTrades.length) * 100)}%` : "—"}</strong></div><div><span>Net R</span><strong>{completedTrades.length ? netR.toFixed(2) : "—"}</strong></div></div><label className="backtest-session-name">Session name<input value={sessionName} onChange={(event) => setSessionName(event.target.value)} /></label><button type="button" className="backtest-save-session" disabled={!selectedId} onClick={saveSession}>Save replay session</button>{savedMessage && <small className="backtest-saved-message">{savedMessage}</small>}</div>
      </div>
      <div className="backtest-trade-log"><div className="backtest-panel-heading"><div><strong>Trade log</strong><span>Unrealised trades remain open until a future visible candle reaches SL or TP.</span></div></div>{trades.length ? <div className="backtest-trade-table"><div className="backtest-trade-table-head"><span>Side</span><span>Entry</span><span>Stop</span><span>Target</span><span>Result</span></div>{trades.map((trade) => <div className="backtest-trade-table-row" key={trade.id}><span>{trade.side.toUpperCase()}</span><span>{trade.entry.toFixed(5)}</span><span>{trade.stop.toFixed(5)}</span><span>{trade.target.toFixed(5)}</span><span>{trade.exit === undefined ? "OPEN" : `${trade.result?.toUpperCase()} · ${(trade.pnl || 0).toFixed(2)}R`}</span></div>)}</div> : <p className="backtest-no-trades">No simulated trades yet. Advance the replay and place your first practice trade.</p>}</div>
      <p className="backtest-status" role="status">{status}</p>
      <p className="backtest-disclaimer">Educational simulation only. Bid/Ask execution is used when tick quotes are available; imported data quality, gaps, broker differences and slippage affect results. When one candle touches both stop and target, EDGE assumes the stop was hit first. No live orders are sent.</p>
      </div>}
    </section>
  );
}
