import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { CandlestickSeries, ColorType, createChart, type IChartApi, type UTCTimestamp } from "lightweight-charts";
import "./BacktestingWorkspace.css";

type Candle = { time: number; open: number; high: number; low: number; close: number; askOpen?: number; askHigh?: number; askLow?: number; askClose?: number; volume: number };
type Dataset = { id: string; symbol: string; source: string; licenseStatus?: string; count: number; firstTime: number; lastTime: number; importedAt: number };
type SimTrade = { id: string; side: "long" | "short"; entryTime: number; entry: number; stop: number; target: number; exitTime?: number; exit?: number; result?: "win" | "loss"; pnl?: number };
const DB_NAME = "yemzy-edge-backtesting";
const DB_VERSION = 3;
const MAX_IN_MEMORY_CANDLES = 300000;
const FX_PAIR_GROUPS: Record<string, string[]> = {"Major pairs":["EUR/USD","GBP/USD","USD/JPY","USD/CHF","USD/CAD","AUD/USD","NZD/USD"],"Minor pairs":["EUR/GBP","EUR/JPY","EUR/CHF","EUR/CAD","EUR/AUD","EUR/NZD","GBP/JPY","GBP/CHF","GBP/CAD","GBP/AUD","GBP/NZD","AUD/JPY","AUD/CHF","AUD/CAD","AUD/NZD","NZD/JPY","NZD/CHF","NZD/CAD","CAD/JPY","CAD/CHF","CHF/JPY"],"European crosses":["EUR/PLN","EUR/HUF","EUR/CZK","EUR/SEK","EUR/NOK","EUR/DKK","EUR/TRY","GBP/PLN","GBP/SEK","GBP/NOK","GBP/TRY","CHF/PLN"],"Asia-Pacific":["USD/CNH","USD/SGD","USD/HKD","USD/KRW","USD/INR","USD/THB","USD/TWD","USD/IDR","USD/PHP","AUD/SGD","AUD/NZD","NZD/SGD","SGD/JPY","CNH/JPY"],"Emerging markets":["USD/MXN","USD/ZAR","USD/TRY","USD/BRL","USD/PLN","USD/HUF","USD/CZK","USD/SEK","USD/NOK","USD/DKK","USD/ILS","USD/SAR","USD/AED","USD/EGP","USD/NGN","USD/KES"]};
const FX_PAIRS = Object.values(FX_PAIR_GROUPS).flat();
const MARKET_INSTRUMENTS: Record<string, string[]> = { Forex: FX_PAIRS, Crypto: ["BTC/USDT","ETH/USDT","BNB/USDT","SOL/USDT","XRP/USDT","ADA/USDT","DOGE/USDT","AVAX/USDT"], Metals: ["XAU/USD","XAG/USD","XPT/USD","XPD/USD"], Indices: ["US100","US500","US30","GER40","UK100","JP225","AUS200"], Stocks: ["AAPL","MSFT","NVDA","TSLA","AMZN","GOOGL","META","NFLX"] };
/* Chart toolbar panels are intentionally overlaid so the chart keeps its height. */
type ChartTool = "cursor" | "trend" | "ray" | "horizontal" | "vertical" | "rectangle" | "circle" | "triangle" | "long-position" | "short-position";
type ChartDrawing = { id: string; kind: "trend" | "ray" | "horizontal" | "vertical" | "rectangle" | "circle" | "triangle" | "long-position" | "short-position"; time1: number; price1: number; time2: number; price2: number; nx1?: number; ny1?: number; nx2?: number; ny2?: number; nyTarget?: number; nyStop?: number; color: string; fill: string; lineWidth: number };
type ChartToolDefinition = { id: ChartTool; label: string };
type ChartToolCategory = { id: string; label: string; tools: ChartToolDefinition[] };
const TOOL_CATEGORIES: ChartToolCategory[] = [{ id: "cursor", label: "Cursor", tools: [{ id: "cursor", label: "Cursor" }] }, { id: "trend", label: "Trend line", tools: [{ id: "trend", label: "Trend line" }, { id: "horizontal", label: "Horizontal line" }, { id: "ray", label: "Ray" }, { id: "vertical", label: "Vertical line" }] }, { id: "shapes", label: "Shapes", tools: [{ id: "rectangle", label: "Rectangle" }, { id: "circle", label: "Circle" }, { id: "triangle", label: "Triangle" }] }, { id: "positions", label: "Positions", tools: [{ id: "long-position", label: "Long position" }, { id: "short-position", label: "Short position" }] }];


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

  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [chartPanel, setChartPanel] = useState<"timeframe" | "tools" | null>(null);
  const [toolCategory, setToolCategory] = useState("cursor");
  const [favouriteTools, setFavouriteTools] = useState<string[]>([]);
  const positionDragRef = useRef<{ time: number; price: number; nx: number; ny: number; normalizedOnly: boolean } | null>(null);
  const touchPlacementRef = useRef<{ time: number; price: number; nx: number; ny: number; normalizedOnly: boolean } | null>(null);
  const [placementCursor, setPlacementCursor] = useState<{ x: number; y: number } | null>(null);
  const [showDataLibrary, setShowDataLibrary] = useState(false);
  const [drawingTool, setDrawingTool] = useState<ChartTool>("cursor");
  const [drawings, setDrawings] = useState<ChartDrawing[]>([]);
  const [dragStart, setDragStart] = useState<{time:number;price:number;nx:number;ny:number;normalizedOnly:boolean}|null>(null);
  const [drawingPreviewPoint, setDrawingPreviewPoint] = useState<{time:number;price:number;nx:number;ny:number;normalizedOnly:boolean}|null>(null);
  const [drawingColor, setDrawingColor] = useState("#f4c76b");
  const [drawingFill, setDrawingFill] = useState("#f4c76b");
  const [drawingWidth, setDrawingWidth] = useState(2);
  const [selectedDrawingId, setSelectedDrawingId] = useState("");
  const [selectedTradeId, setSelectedTradeId] = useState("");
  const tradeLevelDragRef = useRef<{ id: string; level: "stop" | "target" } | null>(null);
  const drawingDragRef = useRef<{ id: string; mode: "move" | "resize-target" | "resize-stop"; startX: number; startY: number; original: ChartDrawing; startPixels: {x1:number;y1:number;x2:number;y2:number} } | null>(null);
  const [floatingToolbarPosition, setFloatingToolbarPosition] = useState<{left:number;top:number}|null>(null);
  const [floatingToolbarVisible, setFloatingToolbarVisible] = useState(true);
  const toolbarDragRef = useRef<{x:number;y:number;left:number;top:number}|null>(null);
  const [chartRevision, setChartRevision] = useState(0);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [cursor, setCursor] = useState(0);
  const [status, setStatus] = useState("Import a HistData tick CSV, YEMZY EDGE .jsonl.gz dataset, or supported OHLC CSV to begin.");
  const [busy, setBusy] = useState(false);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const [positionPreview, setPositionPreview] = useState<{ start: { time: number; price: number }; end: { time: number; price: number }; side: "long" | "short" } | null>(null);
  const [trades, setTrades] = useState<SimTrade[]>([]);
  const selectedDataset = datasets.find((item) => item.id === selectedId);
  const current = candles[cursor];

  const refreshDatasets = useCallback(async () => {
    const db = await openDatabase();
    const all = await new Promise<Dataset[]>((resolve, reject) => {
      const request = db.transaction("datasets", "readonly").objectStore("datasets").getAll();
      request.onsuccess = () => resolve(request.result as Dataset[]);
      request.onerror = () => reject(request.error);
    });
    db.close();
    setDatasets(all.sort((a, b) => b.importedAt - a.importedAt));
  }, [selectedId]);

  useEffect(() => { refreshDatasets().catch((error) => setStatus(error instanceof Error ? error.message : "Could not load local datasets.")); }, [refreshDatasets]);
  useEffect(() => { try { const saved = JSON.parse(localStorage.getItem("yemzy-edge-chart-favourites-v1") || "[]"); if (Array.isArray(saved)) setFavouriteTools(saved.filter((item): item is string => typeof item === "string")); } catch { setFavouriteTools([]); } }, []);
  useEffect(() => { try { const saved = localStorage.getItem("yemzy-edge-chart-timeframe-v1"); if (saved && ["1m","5m","15m","30m","1h","4h","1D","1W","1M"].includes(saved)) setTimeframe(saved); } catch { /* Keep the default timeframe when storage is unavailable. */ } }, []);
  useEffect(() => { localStorage.setItem("yemzy-edge-chart-favourites-v1", JSON.stringify(favouriteTools)); }, [favouriteTools]);

  useEffect(() => {
    if (!selectedId) { candlesRef.current = []; setCandles([]); setCursor(0); setTrades([]); setPositionPreview(null); setBusy(false); return; }
    let cancelled = false;
    setBusy(true);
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
    if (!replayPlaying) return;
    if (!candles.length || cursor >= candles.length - 1) { setReplayPlaying(false); return; }
    const timer = window.setInterval(() => {
      setCursor((value) => {
        if (value >= candles.length - 1) { setReplayPlaying(false); return value; }
        return value + 1;
      });
    }, Math.max(40, Math.round(1000 / replaySpeed)));
    return () => window.clearInterval(timer);
  }, [replayPlaying, replaySpeed, candles.length, cursor]);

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
    if (drawing.nx1 !== undefined && drawing.ny1 !== undefined && drawing.nx2 !== undefined && drawing.ny2 !== undefined) {
      return { x1: drawing.nx1 * chartSize.width, y1: drawing.ny1 * chartSize.height, x2: drawing.nx2 * chartSize.width, y2: drawing.ny2 * chartSize.height };
    }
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
  const selectedDrawing = drawings.find((item) => item.id === selectedDrawingId);
  const selectedDrawingCoords = selectedDrawing ? drawingPixel(selectedDrawing) : null;
  function selectDrawing(event: ReactPointerEvent<SVGElement>, drawing: ChartDrawing) {
    event.stopPropagation();
    event.preventDefault();
    setChartPanel(null);
    if (selectedDrawingId === drawing.id && !floatingToolbarVisible) {
      const pixels = drawingPixel(drawing);
      if (!pixels) return;
      drawingDragRef.current = { id:drawing.id, mode:"move", startX:event.clientX, startY:event.clientY, original:drawing, startPixels:pixels };
      const svg = event.currentTarget.ownerSVGElement;
      if (svg) svg.setPointerCapture(event.pointerId);
      return;
    }
    if (selectedDrawingId === drawing.id) return;
    setSelectedDrawingId(drawing.id);
    setSelectedTradeId("");
    setFloatingToolbarVisible(true);
    setFloatingToolbarPosition(null);
    setDrawingColor(drawing.color); setDrawingFill(drawing.fill); setDrawingWidth(drawing.lineWidth);
  }
  function selectPositionHandle(event: ReactPointerEvent<SVGCircleElement>, drawing: ChartDrawing, handle: "target" | "stop") {
    event.stopPropagation();
    event.preventDefault();
    setSelectedDrawingId(drawing.id);
    setFloatingToolbarVisible(true);
    setDrawingColor(drawing.color); setDrawingFill(drawing.fill); setDrawingWidth(drawing.lineWidth);
    const pixels = drawingPixel(drawing);
    if (!pixels) return;
    drawingDragRef.current = { id: drawing.id, mode: handle === "target" ? "resize-target" : "resize-stop", startX: event.clientX, startY: event.clientY, original: drawing, startPixels: pixels };
    event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
  }
  function moveSelectedDrawing(event: ReactPointerEvent<SVGSVGElement>) {
    const drag=drawingDragRef.current; if(!drag) return;
    const rect=chartHost.current?.getBoundingClientRect(); if(!rect) return;
    const dx=(event.clientX-drag.startX)/rect.width, dy=(event.clientY-drag.startY)/rect.height;
    const p=drag.startPixels, w=chartSize.width, h=chartSize.height;
    if (drag.mode === "resize-target" || drag.mode === "resize-stop") {
      const originalLevel = drag.mode === "resize-target" ? (drag.original.nyTarget ?? p.y1 / h) : (drag.original.nyStop ?? p.y2 / h);
      const nextLevel = Math.max(0, Math.min(1, originalLevel + dy));
      setDrawings(items => items.map(item => item.id !== drag.id ? item : drag.mode === "resize-target" ? { ...item, nyTarget: nextLevel } : { ...item, nyStop: nextLevel }));
      return;
    }
    setDrawings(items=>items.map(item=>item.id!==drag.id?item:{
      ...item,
      nx1:Math.max(0,Math.min(1,p.x1/w+dx)), ny1:Math.max(0,Math.min(1,p.y1/h+dy)),
      nx2:Math.max(0,Math.min(1,p.x2/w+dx)), ny2:Math.max(0,Math.min(1,p.y2/h+dy)),
      ...(item.nyTarget!==undefined?{nyTarget:Math.max(0,Math.min(1,item.nyTarget+dy))}:{}),
      ...(item.nyStop!==undefined?{nyStop:Math.max(0,Math.min(1,item.nyStop+dy))}:{}),
    }));
  }
  function startTradeLevelDrag(event: ReactPointerEvent<SVGCircleElement>, trade: SimTrade, level: "stop" | "target") {
    event.preventDefault(); event.stopPropagation();
    setSelectedTradeId(trade.id); setSelectedDrawingId("");
    tradeLevelDragRef.current = { id: trade.id, level };
    event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
  }
  function moveSelectedTrade(event: ReactPointerEvent<SVGSVGElement>) {
    const drag = tradeLevelDragRef.current;
    if (!drag) return;
    const rect = chartHost.current?.getBoundingClientRect();
    const coordinateToPrice = (seriesRef.current as typeof seriesRef.current & { coordinateToPrice?: (coordinate: number) => number | null })?.coordinateToPrice;
    if (!rect || !coordinateToPrice) return;
    const price = coordinateToPrice(event.clientY - rect.top);
    if (price === null || !Number.isFinite(price)) return;
    setTrades(items => items.map(trade => {
      if (trade.id !== drag.id) return trade;
      const epsilon = Math.max(Math.abs(trade.entry) * 0.000001, 0.00000001);
      if (drag.level === "stop") return { ...trade, stop: trade.side === "long" ? Math.min(price, trade.entry - epsilon) : Math.max(price, trade.entry + epsilon) };
      return { ...trade, target: trade.side === "long" ? Math.max(price, trade.entry + epsilon) : Math.min(price, trade.entry - epsilon) };
    }));
  }
  function finishTradeLevelDrag() { tradeLevelDragRef.current = null; }
  function finishDrawingMove(){drawingDragRef.current=null;}
  function startToolbarMove(event: ReactPointerEvent<HTMLSpanElement>) {
    const panel=chartHost.current?.parentElement; if(!panel)return;
    const current=floatingToolbarPosition || {left:Math.max(8,Math.min(chartSize.width-270,(selectedDrawingCoords?.x1??30)+12)),top:Math.max(42,Math.min(chartSize.height+42-54,42+(selectedDrawingCoords?.y1??30)+12))};
    toolbarDragRef.current={x:event.clientX,y:event.clientY,left:current.left,top:current.top};
    event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault();
  }
  function moveToolbar(event: React.PointerEvent<HTMLSpanElement>) {
    const drag=toolbarDragRef.current;if(!drag)return;
    const panel=chartHost.current?.parentElement?.getBoundingClientRect();if(!panel)return;
    setFloatingToolbarPosition({left:Math.max(4,Math.min(panel.width-100,drag.left+event.clientX-drag.x)),top:Math.max(4,Math.min(panel.height-42,drag.top+event.clientY-drag.y))});
  }

  async function importCsv(file: File) {
    setBusy(true); setStatus("Reading and validating historical candles…");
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

  function addPositionFromDrag(start: { time: number; price: number; nx?: number; ny?: number; normalizedOnly?: boolean }, end: { time: number; price: number; nx?: number; ny?: number; normalizedOnly?: boolean }, positionSide: "long" | "short") {
    const direction = positionSide === "long" ? 1 : -1;
    if (candles.length && !start.normalizedOnly && !end.normalizedOnly) {
      const distance = Math.abs(end.price - start.price);
      if (!Number.isFinite(distance) || distance <= 0) return;
      const entry = start.price;
      const trade: SimTrade = { id: `trade-${Date.now()}`, side: positionSide, entryTime: start.time, entry, stop: entry - direction * distance, target: entry + direction * distance };
      setTrades((previous) => [...previous, trade]);
      setStatus(`${positionSide.toUpperCase()} practice position placed. Green = target; red = stop-loss. Resume replay to follow its outcome.`);
    } else {
      const entryY=start.ny??0.5;
      const distance=Math.max(0.012,Math.abs((end.ny??entryY)-entryY));
      const targetY=positionSide==="long"?entryY-distance:entryY+distance;
      const stopY=positionSide==="long"?entryY+distance:entryY-distance;
      const id=`position-${Date.now()}`;
      const position:ChartDrawing={id,kind:positionSide==="long"?"long-position":"short-position",time1:0,price1:0,time2:0,price2:0,nx1:start.nx??0.2,nx2:Math.max((start.nx??0.2)+0.08,end.nx??0.8),ny1:entryY,ny2:entryY,nyTarget:Math.max(0,Math.min(1,targetY)),nyStop:Math.max(0,Math.min(1,stopY)),color:"#d7dfeb",fill:"#22b58c",lineWidth:1};
      setDrawings(items=>[...items,position]);
      setSelectedDrawingId(id);setFloatingToolbarPosition(null);
      setStatus(`${positionSide.toUpperCase()} position created as one connected object. Drag the object to move all levels together.`);
    }
    setDrawingTool("cursor"); setToolCategory("cursor"); setPositionPreview(null);
  }
  function toggleFavourite(tool: string) { setFavouriteTools((items) => items.includes(tool) ? items.filter((item) => item !== tool) : [...items, tool]); }
  function pointAt(clientX: number, clientY: number) {
    if (!chartHost.current) return null;
    const rect = chartHost.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const time = chartRef.current?.timeScale().coordinateToTime(clientX - rect.left);
    const price = (seriesRef.current as typeof seriesRef.current & { coordinateToPrice?: (coordinate: number) => number | null })?.coordinateToPrice?.(clientY - rect.top);
    // Empty charts have no time/price domain yet; use stable canvas coordinates.
    if (!candles.length || typeof time !== "number" || price === null || price === undefined || !Number.isFinite(price)) {
      return { time: 0, price: 0, nx, ny, normalizedOnly: true };
    }
    return { time, price, nx, ny, normalizedOnly: false };
  }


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
      {showDataLibrary && <div className={workspaceOpen ? "backtest-data-panel backtest-data-panel-overlay" : "backtest-data-panel"}>
        <div className="backtest-panel-heading"><div><strong>Historical data library</strong><span>Choose a market and instrument, then import its genuine OHLC history. Imported candles stay in this browser on this device.</span></div><label className="backtest-import-button">{busy ? "Processing…" : "＋ Import candles"}<input type="file" accept=".csv,text/csv,.txt,text/plain,.jsonl.gz,.gz" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void importCsv(file); event.currentTarget.value = ""; }} /></label></div>
        <div className="backtest-instrument-row"><label>Market<select value={marketType} onChange={(event) => { const next = event.target.value; setMarketType(next); setSelectedSymbol(next === "Forex" ? "EUR/USD" : next === "Crypto" ? "BTC/USDT" : next === "Metals" ? "XAU/USD" : next === "Indices" ? "US100" : "AAPL"); }}><option>Forex</option><option>Crypto</option><option>Metals</option><option>Indices</option><option>Stocks</option></select></label><label>Instrument<select value={selectedSymbol} onChange={(event) => setSelectedSymbol(event.target.value)}>{(marketType === "Forex" ? ["EUR/USD","GBP/USD","USD/JPY","GBP/JPY","AUD/USD","USD/CAD","NZD/USD","EUR/GBP","EUR/JPY"] : marketType === "Crypto" ? ["BTC/USDT","ETH/USDT","BNB/USDT","SOL/USDT","XRP/USDT","ADA/USDT"] : marketType === "Metals" ? ["XAU/USD","XAG/USD"] : marketType === "Indices" ? ["US100","US500","US30","GER40","UK100"] : ["AAPL","MSFT","NVDA","TSLA","AMZN","GOOGL"]).map((symbol) => <option key={symbol} value={symbol}>{symbol}</option>)}</select></label><span className="backtest-instrument-note">Instrument labels organise your imported datasets; actual availability depends on the historical source.</span></div>
        {datasets.length > 0 ? <div className="backtest-dataset-row"><label>Dataset<select value={selectedId} onChange={(event) => { const id = event.target.value; setSelectedId(id); const item = datasets.find((dataset) => dataset.id === id); setDateFrom(item ? new Date(item.firstTime * 1000).toISOString().slice(0, 10) : ""); setDateTo(item ? new Date(item.lastTime * 1000).toISOString().slice(0, 10) : ""); }}><option value="">Choose historical dataset</option>{datasets.map((item) => <option key={item.id} value={item.id}>{item.symbol} · {item.count.toLocaleString()} candles</option>)}</select></label><div className="backtest-coverage"><span>Available coverage</span><strong>{selectedDataset ? `${formatDate(selectedDataset.firstTime)} — ${formatDate(selectedDataset.lastTime)}` : "—"}</strong></div><label>From<input type="date" value={dateFrom} min={selectedDataset ? new Date(selectedDataset.firstTime * 1000).toISOString().slice(0, 10) : undefined} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} /></label><label>To<input type="date" value={dateTo} min={dateFrom || undefined} max={selectedDataset ? new Date(selectedDataset.lastTime * 1000).toISOString().slice(0, 10) : undefined} onChange={(event) => setDateTo(event.target.value)} /></label></div> : <div className="backtest-empty-data"><strong>Your historical library is empty.</strong><p>Import HistData tick CSV, a YEMZY EDGE compressed Bid/Ask .jsonl.gz dataset, or supported OHLC CSV. EDGE preserves missing periods and does not invent prices.</p></div>}
        <div className="backtest-library-actions"><button type="button" onClick={()=>setShowDataLibrary(false)}>Close library</button></div>
      </div>}
      {workspaceOpen && <div className="backtest-workspace-screen">
      <div className="backtest-workspace-topbar"><button type="button" onClick={() => {setWorkspaceOpen(false);}}>← Markets</button><div><strong>{selectedSymbol}</strong><span>{selectedDataset ? `${selectedDataset.count.toLocaleString()} local candles` : "No local historical data"}</span></div><button type="button" onClick={() => setShowDataLibrary((value) => !value)}>＋ Data</button></div>
      <div className="backtest-chart-layout">

        <div className="backtest-chart-panel">
        <div className="backtest-chart-toolbar"><div><strong>{selectedSymbol}</strong><span>{timeframe} · {current ? formatDate(current.time) : "No replay loaded"}</span></div><button type="button" className="backtest-expand-chart" onClick={() => { const target = chartHost.current?.parentElement; if (target && !document.fullscreenElement) void target.requestFullscreen?.(); else if (document.fullscreenElement) void document.exitFullscreen?.(); }} aria-label="Expand chart">⛶</button></div>
        <div className={`backtest-chart-canvas ${drawingTool === "cursor" ? "drawing-cursor" : "drawing-active"}`} ref={chartHost}>
          {!candles.length && <div className="backtest-chart-empty">{busy ? "Loading historical candles…" : selectedDataset ? "No candles in this date range." : "No local history for this pair yet. Import historical data to populate the chart."}</div>}
          <svg className="backtest-drawing-layer" viewBox={`0 0 ${chartSize.width} ${chartSize.height}`} aria-label="Chart drawings"
            style={{ pointerEvents: "auto", touchAction: "none" }}
            onPointerDown={(event) => {
              if(drawingTool==="cursor") return;
              event.preventDefault();event.stopPropagation();
              const point=pointAt(event.clientX,event.clientY);if(!point)return;
              if(event.pointerType==="touch"&&!touchPlacementRef.current){touchPlacementRef.current=point;setPlacementCursor({x:point.nx*chartSize.width,y:point.ny*chartSize.height});return;}
              const startPoint=event.pointerType==="touch"?(touchPlacementRef.current||point):point;
              touchPlacementRef.current=null;setPlacementCursor(null);event.currentTarget.setPointerCapture(event.pointerId);
              if(drawingTool==="long-position"||drawingTool==="short-position"){positionDragRef.current=startPoint;setPositionPreview({start:startPoint,end:point,side:drawingTool==="long-position"?"long":"short"});}
              else{setDragStart(startPoint);setDrawingPreviewPoint(point);}
            }}
            onPointerMove={(event) => {
              if(drawingTool==="cursor"){moveSelectedDrawing(event);moveSelectedTrade(event);return;}
              const point=pointAt(event.clientX,event.clientY);if(!point)return;
              if(event.pointerType==="touch"&&!positionDragRef.current&&!dragStart&&touchPlacementRef.current)setPlacementCursor({x:point.nx*chartSize.width,y:point.ny*chartSize.height});
              if(positionDragRef.current)setPositionPreview({start:positionDragRef.current,end:point,side:drawingTool==="long-position"?"long":"short"});
              if(dragStart)setDrawingPreviewPoint(point);
            }}
            onPointerUp={(event) => {
              if(drawingTool==="cursor"&&(drawingDragRef.current||tradeLevelDragRef.current)){finishDrawingMove();finishTradeLevelDrag();return;}
              event.preventDefault();event.stopPropagation();
              const end=pointAt(event.clientX,event.clientY)||drawingPreviewPoint;
              if(positionDragRef.current){const startPoint=positionDragRef.current;positionDragRef.current=null;if(end)addPositionFromDrag(startPoint,end,drawingTool==="long-position"?"long":"short");setDrawingTool("cursor");setChartPanel(null);touchPlacementRef.current=null;setPlacementCursor(null);return;}
              if(!dragStart||drawingTool==="cursor")return;
              const start=dragStart;setDragStart(null);setDrawingPreviewPoint(null);if(!end)return;
              const drawing:ChartDrawing={id:`${Date.now()}-${Math.random().toString(36).slice(2,7)}`,kind:drawingTool as ChartDrawing["kind"],time1:start.time,price1:start.price,time2:end.time,price2:end.price,...(start.normalizedOnly||end.normalizedOnly?{nx1:start.nx,ny1:start.ny,nx2:end.nx,ny2:end.ny}:{}),color:drawingColor,fill:drawingFill,lineWidth:drawingWidth};
              setDrawings(items=>[...items,drawing]);setSelectedDrawingId(drawing.id);setFloatingToolbarVisible(true);setFloatingToolbarPosition(null);setDrawingTool("cursor");setChartPanel(null);
            }}
            onPointerCancel={() => {finishDrawingMove();finishTradeLevelDrag();positionDragRef.current=null;setPositionPreview(null);setDragStart(null);setDrawingPreviewPoint(null);touchPlacementRef.current=null;setPlacementCursor(null);setDrawingTool("cursor");setChartPanel(null);}}>
            {placementCursor && drawingTool !== "cursor" && <g pointerEvents="none" className="edge-placement-crosshair">
              <line x1={placementCursor.x-8} y1={placementCursor.y} x2={placementCursor.x+8} y2={placementCursor.y} stroke="#f4c76b" strokeWidth="1.2"/>
              <line x1={placementCursor.x} y1={placementCursor.y-8} x2={placementCursor.x} y2={placementCursor.y+8} stroke="#f4c76b" strokeWidth="1.2"/>
              <circle cx={placementCursor.x} cy={placementCursor.y} r="2" fill="#f4c76b"/>
            </g>}
            {trades.map((trade) => {
              const priceToY = (seriesRef.current as typeof seriesRef.current & {priceToCoordinate?:(price:number)=>number|null})?.priceToCoordinate;
              if (!priceToY) return null;
              const stopY = priceToY(trade.stop), targetY = priceToY(trade.target);
              const entryY = priceToY(trade.entry);
              const entryX = chartRef.current?.timeScale().timeToCoordinate(trade.entryTime as UTCTimestamp) ?? 0;
              const selected = selectedTradeId === trade.id;
              const risk = Math.abs(trade.entry - trade.stop);
              const reward = Math.abs(trade.target - trade.entry);
              const rr = risk > 0 ? reward / risk : 0;
              return <g key={`levels-${trade.id}`} onPointerDown={(event)=>{event.stopPropagation();setSelectedTradeId(trade.id);setSelectedDrawingId("");}}>
                {entryY !== null && stopY !== null && <rect x={entryX} y={Math.min(entryY,stopY)} width={Math.max(1,chartSize.width-entryX)} height={Math.abs(stopY-entryY)} fill="#ef6475" fillOpacity=".13" stroke="#ef6475" strokeOpacity=".75" />}
                {entryY !== null && targetY !== null && <rect x={entryX} y={Math.min(entryY,targetY)} width={Math.max(1,chartSize.width-entryX)} height={Math.abs(targetY-entryY)} fill="#22b58c" fillOpacity=".13" stroke="#22b58c" strokeOpacity=".75" />}
                {entryY !== null && <line x1={entryX} y1={entryY} x2={chartSize.width} y2={entryY} stroke="#d7dfeb" strokeWidth="1" strokeDasharray="4 3" />}
                {stopY !== null && <line x1={entryX} y1={stopY} x2={chartSize.width} y2={stopY} stroke="#ef6475" strokeWidth="1.5" />}
                {targetY !== null && <line x1={entryX} y1={targetY} x2={chartSize.width} y2={targetY} stroke="#22b58c" strokeWidth="1.5" />}
                {entryY !== null && <g pointerEvents="none"><rect x={Math.max(entryX+8, Math.min(chartSize.width-92, (entryX+chartSize.width)/2-42))} y={entryY-10} width="84" height="20" rx="5" fill="#101a29" stroke="#64748b" strokeOpacity=".7"/><text x={Math.max(entryX+8, Math.min(chartSize.width-92, (entryX+chartSize.width)/2-42))+42} y={entryY+3.5} fill="#f1f5f9" fontSize="10" fontWeight="600" textAnchor="middle">RR 1:{rr.toFixed(2)}</text></g>}
                {selected && stopY !== null && <circle cx={Math.min(chartSize.width-18,Math.max(entryX+10,chartSize.width-28))} cy={stopY} r="7" fill="#ef6475" stroke="#fff" strokeWidth="1.5" style={{cursor:"ns-resize",touchAction:"none"}} onPointerDown={(event)=>startTradeLevelDrag(event,trade,"stop")}/>}
                {selected && targetY !== null && <circle cx={Math.min(chartSize.width-18,Math.max(entryX+10,chartSize.width-28))} cy={targetY} r="7" fill="#22b58c" stroke="#fff" strokeWidth="1.5" style={{cursor:"ns-resize",touchAction:"none"}} onPointerDown={(event)=>startTradeLevelDrag(event,trade,"target")}/>}
              </g>;
            })}
            {drawings.map((drawing) => {
              const p = drawingPixel(drawing);
              if (!p) return null;
              const common = { stroke: drawing.color, strokeWidth: drawing.lineWidth, vectorEffect: "non-scaling-stroke" as const };
              const selectProps = { onPointerDown: (event: ReactPointerEvent<SVGElement>) => selectDrawing(event, drawing), pointerEvents: "all" as const, style: { cursor: "pointer" } };
              if (drawing.kind === "long-position" || drawing.kind === "short-position") {
                const targetY=(drawing.nyTarget??p.y1/chartSize.height)*chartSize.height;
                const stopY=(drawing.nyStop??p.y2/chartSize.height)*chartSize.height;
                const left=Math.min(p.x1,p.x2),right=Math.max(left+36,p.x2);
                const profitTop=Math.min(targetY,p.y1),profitHeight=Math.max(1,Math.abs(p.y1-targetY));
                const riskTop=Math.min(p.y1,stopY),riskHeight=Math.max(1,Math.abs(stopY-p.y1));
                return <g key={drawing.id} {...selectProps}>
                  <rect x={left} y={profitTop} width={right-left} height={profitHeight} fill="#22b58c" fillOpacity=".18" stroke="#22b58c" strokeOpacity=".8"/>
                  <rect x={left} y={riskTop} width={right-left} height={riskHeight} fill="#ef6475" fillOpacity=".18" stroke="#ef6475" strokeOpacity=".8"/>
                  <line x1={left} y1={p.y1} x2={right} y2={p.y1} stroke="#e5eaf2" strokeWidth="1.5" strokeDasharray="4 2"/>
                  {(() => { const risk=Math.abs((drawing.nyStop??p.y2/chartSize.height)-p.y1/chartSize.height); const reward=Math.abs((drawing.nyTarget??p.y1/chartSize.height)-p.y1/chartSize.height); const rr=risk>0?reward/risk:0; const badgeX=Math.max(left+8,Math.min(right-82,(left+right)/2-41)); return <g pointerEvents="none"><rect x={badgeX} y={p.y1-10} width="82" height="20" rx="5" fill="#101a29" stroke="#64748b" strokeOpacity=".7"/><text x={badgeX+41} y={p.y1+3.5} fill="#f1f5f9" fontSize="10" fontWeight="600" textAnchor="middle">RR 1:{rr.toFixed(2)}</text></g>; })()}
                  <circle cx={right} cy={p.y1} r="4" fill="#e5eaf2" stroke="#111827"/>
                  {selectedDrawingId===drawing.id&&<><circle cx={left} cy={targetY} r="8" fill="#22b58c" stroke="#fff" strokeWidth="1.5" style={{cursor:"ns-resize",touchAction:"none"}} onPointerDown={(event)=>selectPositionHandle(event,drawing,"target")}/><circle cx={left} cy={stopY} r="8" fill="#ef6475" stroke="#fff" strokeWidth="1.5" style={{cursor:"ns-resize",touchAction:"none"}} onPointerDown={(event)=>selectPositionHandle(event,drawing,"stop")}/></>}
                </g>;
              }
              if (drawing.kind === "horizontal") return <line key={drawing.id} x1={0} y1={p.y1} x2={chartSize.width} y2={p.y1} {...common} {...selectProps} />;
              if (drawing.kind === "vertical") return <line key={drawing.id} x1={p.x1} y1={0} x2={p.x1} y2={chartSize.height} {...common} {...selectProps} />;
              if (drawing.kind === "rectangle") return <rect key={drawing.id} x={Math.min(p.x1,p.x2)} y={Math.min(p.y1,p.y2)} width={Math.max(1,Math.abs(p.x2-p.x1))} height={Math.max(1,Math.abs(p.y2-p.y1))} stroke={drawing.color} strokeWidth={drawing.lineWidth} fill={drawing.fill} fillOpacity={0.18} vectorEffect="non-scaling-stroke" {...selectProps} />;
              if (drawing.kind === "circle") return <ellipse key={drawing.id} cx={(p.x1+p.x2)/2} cy={(p.y1+p.y2)/2} rx={Math.max(1,Math.abs(p.x2-p.x1)/2)} ry={Math.max(1,Math.abs(p.y2-p.y1)/2)} stroke={drawing.color} strokeWidth={drawing.lineWidth} fill={drawing.fill} fillOpacity={0.12} vectorEffect="non-scaling-stroke" {...selectProps} />;
              if (drawing.kind === "triangle") return <polygon key={drawing.id} points={`${(p.x1+p.x2)/2},${Math.min(p.y1,p.y2)} ${Math.max(p.x1,p.x2)},${Math.max(p.y1,p.y2)} ${Math.min(p.x1,p.x2)},${Math.max(p.y1,p.y2)}`} stroke={drawing.color} strokeWidth={drawing.lineWidth} fill={drawing.fill} fillOpacity={0.12} vectorEffect="non-scaling-stroke" {...selectProps} />;
              if (drawing.kind === "ray") {
                const endY = p.x2 === p.x1 ? p.y2 : p.y1 + ((p.y2-p.y1)/(p.x2-p.x1))*(chartSize.width-p.x1);
                return <line key={drawing.id} x1={p.x1} y1={p.y1} x2={chartSize.width} y2={endY} {...common} {...selectProps} />;
              }
              return <line key={drawing.id} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} {...common} {...selectProps} />;
            })}
            {dragStart && drawingPreviewPoint && (() => {
              const preview: ChartDrawing = { id: "preview", kind: drawingTool as ChartDrawing["kind"], time1: dragStart.time, price1: dragStart.price, time2: drawingPreviewPoint.time, price2: drawingPreviewPoint.price, ...(dragStart.normalizedOnly || drawingPreviewPoint.normalizedOnly ? { nx1: dragStart.nx, ny1: dragStart.ny, nx2: drawingPreviewPoint.nx, ny2: drawingPreviewPoint.ny } : {}), color: drawingColor, fill: drawingFill, lineWidth: drawingWidth };
              const p = drawingPixel(preview);
              if (!p) return null;
              return drawingTool === "rectangle"
                ? <rect x={Math.min(p.x1,p.x2)} y={Math.min(p.y1,p.y2)} width={Math.max(1,Math.abs(p.x2-p.x1))} height={Math.max(1,Math.abs(p.y2-p.y1))} fill={drawingFill} fillOpacity=".1" stroke={drawingColor} strokeDasharray="4 3" strokeWidth={drawingWidth} pointerEvents="none"/>
                : drawingTool === "circle"
                  ? <ellipse cx={(p.x1+p.x2)/2} cy={(p.y1+p.y2)/2} rx={Math.max(1,Math.abs(p.x2-p.x1)/2)} ry={Math.max(1,Math.abs(p.y2-p.y1)/2)} fill={drawingFill} fillOpacity=".1" stroke={drawingColor} strokeDasharray="4 3" strokeWidth={drawingWidth} pointerEvents="none"/>
                  : drawingTool === "triangle"
                    ? <polygon points={`${(p.x1+p.x2)/2},${Math.min(p.y1,p.y2)} ${Math.max(p.x1,p.x2)},${Math.max(p.y1,p.y2)} ${Math.min(p.x1,p.x2)},${Math.max(p.y1,p.y2)}`} fill={drawingFill} fillOpacity=".1" stroke={drawingColor} strokeDasharray="4 3" strokeWidth={drawingWidth} pointerEvents="none"/>
                    : drawingTool === "horizontal"
                      ? <line x1={0} y1={p.y1} x2={chartSize.width} y2={p.y1} stroke={drawingColor} strokeDasharray="4 3" strokeWidth={drawingWidth} pointerEvents="none"/>
                      : drawingTool === "vertical"
                        ? <line x1={p.x1} y1={0} x2={p.x1} y2={chartSize.height} stroke={drawingColor} strokeDasharray="4 3" strokeWidth={drawingWidth} pointerEvents="none"/>
                        : <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={drawingColor} strokeDasharray="4 3" strokeWidth={drawingWidth} pointerEvents="none"/>;
            })()}
            {positionPreview && (() => { const y0=(seriesRef.current as typeof seriesRef.current & {priceToCoordinate?:(price:number)=>number|null})?.priceToCoordinate?.(positionPreview.start.price); const y1=(seriesRef.current as typeof seriesRef.current & {priceToCoordinate?:(price:number)=>number|null})?.priceToCoordinate?.(positionPreview.end.price); const x=chartRef.current?.timeScale().timeToCoordinate(positionPreview.start.time as UTCTimestamp) ?? 0; if(y0===null||y0===undefined||y1===null||y1===undefined)return null; const distance=Math.abs(y1-y0); const targetY=positionPreview.side==="long"?y0-distance:y0+distance; const stopY=positionPreview.side==="long"?y0+distance:y0-distance; return <g><rect x={x} y={Math.min(y0,targetY)} width={Math.max(1,chartSize.width-x)} height={Math.abs(y0-targetY)} fill="#22b58c" fillOpacity=".16" stroke="#22b58c" strokeDasharray="4 3"/><rect x={x} y={Math.min(y0,stopY)} width={Math.max(1,chartSize.width-x)} height={Math.abs(y0-stopY)} fill="#ef6475" fillOpacity=".16" stroke="#ef6475" strokeDasharray="4 3"/></g>; })()}
          </svg>
        </div>
        <div className="backtest-chart-drawing-tools" aria-label="Chart controls">
          <button type="button" className={chartPanel==="timeframe"?"active":""} aria-expanded={chartPanel==="timeframe"} onClick={()=>setChartPanel((value)=>value==="timeframe"?null:"timeframe")}><span className="chart-control-icon">◷</span><strong>{timeframe.toUpperCase()}</strong></button>
          <button type="button" className={chartPanel==="tools"?"active":""} aria-label={drawingTool === "cursor" ? "Drawing tools" : `Active tool: ${drawingTool}`} aria-expanded={chartPanel==="tools"} onClick={()=>setChartPanel((value)=>value==="tools"?null:"tools")}><span className="chart-control-icon">{drawingTool==="cursor"?"✎":drawingTool==="rectangle"?"▭":drawingTool==="circle"?"◯":drawingTool==="triangle"?"△":drawingTool==="horizontal"?"━":drawingTool==="vertical"?"┃":drawingTool==="ray"?"↗":drawingTool==="trend"?"／":drawingTool==="long-position"?"↗":"↘"}</span></button>
          <button type="button" className="chart-replay-soon" disabled={!candles.length || busy} title={!candles.length ? "Load a genuine historical dataset before replay" : replayPlaying ? "Pause candle replay" : "Play candle replay"} onClick={() => {
            if (!candles.length || busy) return;
            if (cursor >= candles.length - 1) setCursor(0);
            setReplayPlaying((value) => !value);
          }}><span className="chart-control-icon">{replayPlaying ? "Ⅱ" : "▷"}</span></button>
          <button type="button" className="chart-replay-step" disabled={!candles.length || busy || cursor >= candles.length - 1} title="Step forward one candle" onClick={() => { setReplayPlaying(false); setCursor((value) => Math.min(candles.length - 1, value + 1)); }}>＋1</button>
          <button type="button" className="chart-replay-speed" disabled={!candles.length || busy} title="Change replay speed" onClick={() => setReplaySpeed((value) => value === 1 ? 2 : value === 2 ? 4 : value === 4 ? 8 : 1)}>{replaySpeed}×</button>
        </div>
        {chartPanel&&<div className="chart-tools-popover" role="dialog" aria-label={chartPanel==="timeframe"?"Select timeframe":"Drawing tools"}>
          {chartPanel==="timeframe"?<><div className="chart-popover-heading"><strong>Timeframe</strong><span>Choose chart interval</span></div><div className="chart-timeframe-options">{["1m","5m","15m","30m","1h","4h","1D","1W","1M"].map((item)=><button type="button" key={item} className={timeframe===item?"active":""} onClick={()=>{setTimeframe(item);try{localStorage.setItem("yemzy-edge-chart-timeframe-v1",item);}catch{/* Ignore unavailable storage. */}setChartPanel(null);}}>{item.toUpperCase()}</button>)}</div></>:<>
            <div className="chart-popover-heading"><strong>Drawing tools</strong><span>Choose a tool, then press and drag directly on the chart. EDGE returns to cursor when you release.</span></div>
            <div className="backtest-tool-category-strip"><button type="button" className={toolCategory==="favorites"?"active":""} onClick={()=>setToolCategory("favorites")}>★ Favourites</button>{TOOL_CATEGORIES.map((category)=><button type="button" key={category.id} className={toolCategory===category.id?"active":""} onClick={()=>setToolCategory(category.id)}>{category.label}</button>)}</div>
            <div className="backtest-tool-items">{(toolCategory==="favorites"?TOOL_CATEGORIES.flatMap((category)=>category.tools).filter((tool)=>favouriteTools.includes(tool.id)):TOOL_CATEGORIES.find((category)=>category.id===toolCategory)?.tools||[]).map((tool)=><div className="backtest-tool-item" key={tool.id}><button type="button" className={drawingTool===tool.id?"active":""} aria-pressed={drawingTool===tool.id} onClick={()=>{
              if (tool.id === "cursor") {
                setDrawingTool("cursor"); setDragStart(null); setDrawingPreviewPoint(null); setChartPanel(null); return;
              }
              setDrawingTool(tool.id as ChartTool);
              setDragStart(null); setDrawingPreviewPoint(null);
              setPositionPreview(null); positionDragRef.current=null; touchPlacementRef.current=null; setPlacementCursor(null);
              setSelectedDrawingId(""); setChartPanel(null);
            }}>{tool.label}</button>{tool.id!=="cursor"&&<button type="button" className="backtest-favourite-toggle" aria-label={favouriteTools.includes(tool.id)?"Remove from favourites":"Add to favourites"} onClick={()=>toggleFavourite(tool.id)}>{favouriteTools.includes(tool.id)?"★":"☆"}</button>}</div>)}{toolCategory==="favorites"&&favouriteTools.length===0&&<span className="backtest-favourites-empty">Star a tool to keep it here.</span>}</div>
          </>}
        </div>}
        {floatingToolbarVisible && selectedDrawingId && selectedDrawing && <div className="backtest-tool-edit-controls backtest-floating-drawing-toolbar" role="toolbar" aria-label="Selected drawing settings" style={floatingToolbarPosition || { left: Math.max(8, Math.min(chartSize.width - 270, (selectedDrawingCoords?.x1 ?? 30) + 12)), top: Math.max(42, Math.min(chartSize.height + 42 - 54, 42 + (selectedDrawingCoords?.y1 ?? 30) + 12)) }}>
          <button type="button" className="drawing-toolbar-collapse" aria-label="Hide drawing toolbar" title="Hide toolbar to move drawing" onPointerDown={(event)=>event.stopPropagation()} onClick={()=>setFloatingToolbarVisible(false)}>⌄</button>
          <span className="drawing-edit-title" onPointerDown={startToolbarMove} onPointerMove={moveToolbar} onPointerUp={()=>{toolbarDragRef.current=null;}} style={{cursor:"grab",touchAction:"none"}} title="Drag to move toolbar">⠿ {selectedDrawing.kind}</span>
          {(selectedDrawing.kind === "long-position" || selectedDrawing.kind === "short-position") && <span className="drawing-position-rr">RR 1:{(Math.abs((selectedDrawing.nyTarget ?? selectedDrawing.ny1 ?? 0.5) - (selectedDrawing.ny1 ?? 0.5)) / Math.max(0.0001, Math.abs((selectedDrawing.nyStop ?? selectedDrawing.ny2 ?? 0.5) - (selectedDrawing.ny1 ?? 0.5)))).toFixed(2)}</span>}
          <label>Line <input aria-label="Drawing line colour" type="color" value={drawingColor} onChange={(event)=>{setDrawingColor(event.target.value);setDrawings((items)=>items.map((item)=>item.id===selectedDrawingId?{...item,color:event.target.value}:item));}}/></label>
          {selectedDrawing.kind !== "horizontal" && selectedDrawing.kind !== "vertical" && selectedDrawing.kind !== "long-position" && selectedDrawing.kind !== "short-position" && <label>Fill <input aria-label="Drawing fill colour" type="color" value={drawingFill} onChange={(event)=>{setDrawingFill(event.target.value);setDrawings((items)=>items.map((item)=>item.id===selectedDrawingId?{...item,fill:event.target.value}:item));}}/></label>}
          <label>Width <select aria-label="Drawing line width" value={drawingWidth} onChange={(event)=>{setDrawingWidth(Number(event.target.value));setDrawings((items)=>items.map((item)=>item.id===selectedDrawingId?{...item,lineWidth:Number(event.target.value)}:item));}}><option value={1}>1px</option><option value={2}>2px</option><option value={3}>3px</option><option value={4}>4px</option></select></label>
          <button type="button" onClick={()=>{setDrawings((items)=>items.filter((item)=>item.id!==selectedDrawingId));setSelectedDrawingId("");setFloatingToolbarVisible(false);setFloatingToolbarPosition(null);}}>Delete</button>
          <button type="button" onClick={()=>{setSelectedDrawingId("");setFloatingToolbarVisible(false);setFloatingToolbarPosition(null);}}>Done</button>
        </div>}
        </div>
        </div>
      <p className="backtest-status" role="status">{status}</p>
      <p className="backtest-disclaimer">Educational simulation only. Bid/Ask execution is used when tick quotes are available; imported data quality, gaps, broker differences and slippage affect results. When one candle touches both stop and target, EDGE assumes the stop was hit first. No live orders are sent.</p>
      </div>}
    </section>
  );
}
