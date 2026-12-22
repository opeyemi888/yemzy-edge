import { useEffect, useMemo, useRef, useState } from "react";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import { AreaSeries, CandlestickSeries, ColorType, CrosshairMode, LineSeries, createChart, type UTCTimestamp } from "lightweight-charts";
import "../market.css";
import { supabase } from "../lib/supabase";

type MarketCategory = "Forex" | "Crypto" | "Stocks" | "Indices" | "Commodities";
type MarketPage = "overview" | "watchlist" | "instruments" | "charts" | "analysis" | "events" | "instrument";
type Instrument = { symbol: string; name: string; category: MarketCategory; base?: string; quote?: string };

const instruments: Instrument[] = [
  { symbol: "EURUSD", name: "Euro / US Dollar", category: "Forex", base: "EUR", quote: "USD" },
  { symbol: "GBPUSD", name: "British Pound / US Dollar", category: "Forex", base: "GBP", quote: "USD" },
  { symbol: "USDJPY", name: "US Dollar / Japanese Yen", category: "Forex", base: "USD", quote: "JPY" },
  { symbol: "USDCHF", name: "US Dollar / Swiss Franc", category: "Forex", base: "USD", quote: "CHF" },
  { symbol: "USDCAD", name: "US Dollar / Canadian Dollar", category: "Forex", base: "USD", quote: "CAD" },
  { symbol: "AUDUSD", name: "Australian Dollar / US Dollar", category: "Forex", base: "AUD", quote: "USD" },
  { symbol: "NZDUSD", name: "New Zealand Dollar / US Dollar", category: "Forex", base: "NZD", quote: "USD" },
  { symbol: "EURGBP", name: "Euro / British Pound", category: "Forex", base: "EUR", quote: "GBP" },
  { symbol: "EURJPY", name: "Euro / Japanese Yen", category: "Forex", base: "EUR", quote: "JPY" },
  { symbol: "GBPJPY", name: "British Pound / Japanese Yen", category: "Forex", base: "GBP", quote: "JPY" },
  { symbol: "AUDJPY", name: "Australian Dollar / Japanese Yen", category: "Forex", base: "AUD", quote: "JPY" },
  { symbol: "EURCHF", name: "Euro / Swiss Franc", category: "Forex", base: "EUR", quote: "CHF" },
  { symbol: "BTCUSD", name: "Bitcoin / US Dollar", category: "Crypto", base: "BTC", quote: "USD" },
  { symbol: "ETHUSD", name: "Ethereum / US Dollar", category: "Crypto", base: "ETH", quote: "USD" },
  { symbol: "SOLUSD", name: "Solana / US Dollar", category: "Crypto", base: "SOL", quote: "USD" },
  { symbol: "XRPUSD", name: "XRP / US Dollar", category: "Crypto", base: "XRP", quote: "USD" },
  { symbol: "BNBUSD", name: "BNB / US Dollar", category: "Crypto", base: "BNB", quote: "USD" },
  { symbol: "ADAUSD", name: "Cardano / US Dollar", category: "Crypto", base: "ADA", quote: "USD" },
  { symbol: "DOGEUSD", name: "Dogecoin / US Dollar", category: "Crypto", base: "DOGE", quote: "USD" },
  { symbol: "LTCUSD", name: "Litecoin / US Dollar", category: "Crypto", base: "LTC", quote: "USD" },
  { symbol: "AAPL", name: "Apple Inc.", category: "Stocks" },
  { symbol: "MSFT", name: "Microsoft Corporation", category: "Stocks" },
  { symbol: "NVDA", name: "NVIDIA Corporation", category: "Stocks" },
  { symbol: "AMZN", name: "Amazon.com Inc.", category: "Stocks" },
  { symbol: "GOOGL", name: "Alphabet Inc.", category: "Stocks" },
  { symbol: "META", name: "Meta Platforms Inc.", category: "Stocks" },
  { symbol: "TSLA", name: "Tesla Inc.", category: "Stocks" },
  { symbol: "US500", name: "S&P 500 Index", category: "Indices" },
  { symbol: "NAS100", name: "Nasdaq 100 Index", category: "Indices" },
  { symbol: "US30", name: "Dow Jones Industrial Average", category: "Indices" },
  { symbol: "UK100", name: "FTSE 100 Index", category: "Indices" },
  { symbol: "GER40", name: "DAX 40 Index", category: "Indices" },
  { symbol: "JP225", name: "Nikkei 225 Index", category: "Indices" },
  { symbol: "XAUUSD", name: "Gold / US Dollar", category: "Commodities" },
  { symbol: "XAGUSD", name: "Silver / US Dollar", category: "Commodities" },
  { symbol: "USOIL", name: "US Crude Oil", category: "Commodities" },
  { symbol: "UKOIL", name: "Brent Crude Oil", category: "Commodities" },
  { symbol: "NATGAS", name: "Natural Gas", category: "Commodities" },
  { symbol: "GBPCAD", name: "British Pound / Canadian Dollar", category: "Forex", base: "GBP", quote: "CAD" },
  { symbol: "GBPAUD", name: "British Pound / Australian Dollar", category: "Forex", base: "GBP", quote: "AUD" },
  { symbol: "GBPNZD", name: "British Pound / New Zealand Dollar", category: "Forex", base: "GBP", quote: "NZD" },
  { symbol: "GBPCHF", name: "British Pound / Swiss Franc", category: "Forex", base: "GBP", quote: "CHF" },
  { symbol: "EURAUD", name: "Euro / Australian Dollar", category: "Forex", base: "EUR", quote: "AUD" },
  { symbol: "EURCAD", name: "Euro / Canadian Dollar", category: "Forex", base: "EUR", quote: "CAD" },
  { symbol: "EURNZD", name: "Euro / New Zealand Dollar", category: "Forex", base: "EUR", quote: "NZD" },
  { symbol: "AUDCAD", name: "Australian Dollar / Canadian Dollar", category: "Forex", base: "AUD", quote: "CAD" },
  { symbol: "AUDCHF", name: "Australian Dollar / Swiss Franc", category: "Forex", base: "AUD", quote: "CHF" },
  { symbol: "AUDNZD", name: "Australian Dollar / New Zealand Dollar", category: "Forex", base: "AUD", quote: "NZD" },
  { symbol: "CADJPY", name: "Canadian Dollar / Japanese Yen", category: "Forex", base: "CAD", quote: "JPY" },
  { symbol: "CHFJPY", name: "Swiss Franc / Japanese Yen", category: "Forex", base: "CHF", quote: "JPY" },
  { symbol: "NZDJPY", name: "New Zealand Dollar / Japanese Yen", category: "Forex", base: "NZD", quote: "JPY" },
  { symbol: "NZDCAD", name: "New Zealand Dollar / Canadian Dollar", category: "Forex", base: "NZD", quote: "CAD" },
  { symbol: "CADCHF", name: "Canadian Dollar / Swiss Franc", category: "Forex", base: "CAD", quote: "CHF" },
  { symbol: "NZDCHF", name: "New Zealand Dollar / Swiss Franc", category: "Forex", base: "NZD", quote: "CHF" },
  { symbol: "USDZAR", name: "US Dollar / South African Rand", category: "Forex", base: "USD", quote: "ZAR" },
  { symbol: "USDMXN", name: "US Dollar / Mexican Peso", category: "Forex", base: "USD", quote: "MXN" },
  { symbol: "AVAXUSD", name: "Avalanche / US Dollar", category: "Crypto", base: "AVAX", quote: "USD" },
  { symbol: "LINKUSD", name: "Chainlink / US Dollar", category: "Crypto", base: "LINK", quote: "USD" },
  { symbol: "DOTUSD", name: "Polkadot / US Dollar", category: "Crypto", base: "DOT", quote: "USD" },
  { symbol: "TRXUSD", name: "TRON / US Dollar", category: "Crypto", base: "TRX", quote: "USD" },
  { symbol: "BCHUSD", name: "Bitcoin Cash / US Dollar", category: "Crypto", base: "BCH", quote: "USD" },
  { symbol: "TONUSD", name: "Toncoin / US Dollar", category: "Crypto", base: "TON", quote: "USD" },
  { symbol: "SHIBUSD", name: "Shiba Inu / US Dollar", category: "Crypto", base: "SHIB", quote: "USD" },
  { symbol: "SUIUSD", name: "Sui / US Dollar", category: "Crypto", base: "SUI", quote: "USD" },
  { symbol: "XLMUSD", name: "Stellar / US Dollar", category: "Crypto", base: "XLM", quote: "USD" },
  { symbol: "HBARUSD", name: "Hedera / US Dollar", category: "Crypto", base: "HBAR", quote: "USD" },
  { symbol: "BRK.B", name: "Berkshire Hathaway Class B", category: "Stocks" },
  { symbol: "JPM", name: "JPMorgan Chase & Co.", category: "Stocks" },
  { symbol: "V", name: "Visa Inc.", category: "Stocks" },
  { symbol: "WMT", name: "Walmart Inc.", category: "Stocks" },
  { symbol: "NFLX", name: "Netflix Inc.", category: "Stocks" },
  { symbol: "AMD", name: "Advanced Micro Devices", category: "Stocks" },
  { symbol: "ORCL", name: "Oracle Corporation", category: "Stocks" },
  { symbol: "COST", name: "Costco Wholesale", category: "Stocks" },
  { symbol: "AVGO", name: "Broadcom Inc.", category: "Stocks" },
  { symbol: "KO", name: "The Coca-Cola Company", category: "Stocks" },
  { symbol: "DIS", name: "The Walt Disney Company", category: "Stocks" },
  { symbol: "PFE", name: "Pfizer Inc.", category: "Stocks" },
  { symbol: "INTC", name: "Intel Corporation", category: "Stocks" },
  { symbol: "AUS200", name: "ASX 200 Index", category: "Indices" },
  { symbol: "EU50", name: "EURO STOXX 50 Index", category: "Indices" },
  { symbol: "FRA40", name: "CAC 40 Index", category: "Indices" },
  { symbol: "HK50", name: "Hang Seng Index", category: "Indices" },
  { symbol: "COPPER", name: "Copper", category: "Commodities" },
  { symbol: "PLATINUM", name: "Platinum", category: "Commodities" },
  { symbol: "PALLADIUM", name: "Palladium", category: "Commodities" },
  { symbol: "WHEAT", name: "Wheat", category: "Commodities" },
  { symbol: "CORN", name: "Corn", category: "Commodities" },
  { symbol: "COFFEE", name: "Coffee", category: "Commodities" },
  { symbol: "COTTON", name: "Cotton", category: "Commodities" },
];

const categories: Array<"All" | MarketCategory> = ["All", "Forex", "Crypto", "Stocks", "Indices", "Commodities"];
const sections: Array<{ key: MarketPage; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "watchlist", label: "Watchlist" },
  { key: "instruments", label: "All markets" },
  { key: "charts", label: "Charts" },
  { key: "analysis", label: "Analysis" },
  { key: "events", label: "Events & news" },
];

type WatchlistStore = { lists: Record<string, string[]>; active: string };
const defaultWatchlists: WatchlistStore = { lists: { "My Watchlist": [] }, active: "My Watchlist" };

function readWatchlists(userId: string): WatchlistStore {
  try {
    const raw = window.localStorage.getItem("yemzy-edge-watchlists:" + userId);
    if (!raw) return defaultWatchlists;
    const parsed = JSON.parse(raw) as WatchlistStore;
    if (!parsed || !parsed.lists || !Object.keys(parsed.lists).length) return defaultWatchlists;
    return parsed;
  } catch { return defaultWatchlists; }
}

function InstrumentMark({ instrument }: { instrument: Instrument }) {
  const initials = instrument.category === "Forex" ? (instrument.base || instrument.symbol.slice(0, 3)).slice(0, 2)
    : instrument.category === "Crypto" ? instrument.symbol.slice(0, 2)
    : instrument.symbol.slice(0, 2);
  return <span className={"market-instrument-mark mark-" + instrument.category.toLowerCase()} aria-hidden="true">{initials}</span>;
}

function formatSymbol(symbol: string) {
  const item = instruments.find((entry) => entry.symbol === symbol);
  return item?.category === "Forex" ? (item.base + "/" + item.quote) : symbol;
}

function InstrumentRow({ instrument, watched, quote, onToggle, onOpen }: {
  instrument: Instrument; watched: boolean; quote?: MarketQuote; onToggle: () => void; onOpen: () => void;
}) {
  return (
    <div className="market-instrument-row">
      <button type="button" className="market-instrument-main" onClick={onOpen}>
        <InstrumentMark instrument={instrument} />
        <span className="market-instrument-names">
          <strong>{formatSymbol(instrument.symbol)}</strong>
          <small>{instrument.name}</small>
        </span>
      </button>
      <span className="market-instrument-category">{instrument.category}</span>
      <span className="market-quote-placeholder"><strong>{quote?.close === null || quote?.close === undefined ? "—" : quote.close.toLocaleString(undefined, { maximumFractionDigits: 8 })}</strong><small>{quote?.provider === "BiQuote" ? (quote.stale ? "Stale · BiQuote" : quote.marketState === "closed" ? "Market closed · BiQuote" : "Indicative · BiQuote") : quote ? quote.currency || "Provider quote" : "Awaiting provider"}</small></span>
      <span className={"market-change-placeholder " + (quote?.percentChange === null || quote?.percentChange === undefined ? "" : quote.percentChange >= 0 ? "market-positive" : "market-negative")}>{quote?.percentChange === null || quote?.percentChange === undefined ? "—" : (quote.percentChange > 0 ? "+" : "") + quote.percentChange.toFixed(2) + "%"}</span>
      <button type="button" className={watched ? "market-star-button is-active" : "market-star-button"}
        aria-label={watched ? "Remove from watchlist" : "Add to watchlist"} aria-pressed={watched} onClick={onToggle}>
        {watched ? "★" : "☆"}
      </button>
    </div>
  );
}

type MarketBar = { time: UTCTimestamp; open: number; high: number; low: number; close: number; volume?: number | null };
type MarketQuote = {
  close: number | null; open: number | null; high: number | null; low: number | null;
  previousClose: number | null; change: number | null; percentChange: number | null;
  volume: number | null; datetime: string | null; timestamp: number | null;
  exchange: string | null; currency: string | null; isMarketOpen: boolean;
  provider?: string; dataType?: string; bid?: number | null; ask?: number | null; spread?: number | null;
  marketState?: string; stale?: boolean; quoteAgeSeconds?: number | null; upstreamSource?: string | null;
};

function mergeBiQuoteTickIntoBars(current: MarketBar[], tick: Record<string, unknown>, candleSeconds: number): MarketBar[] {
  if (!current.length || tick.stale === true) return current;
  const rawTimestamp = tick.timestamp;
  const timestampMs = typeof rawTimestamp === "string" ? Date.parse(rawTimestamp)
    : typeof rawTimestamp === "number" ? (rawTimestamp > 1e12 ? rawTimestamp : rawTimestamp * 1000) : Number.NaN;
  const mid = Number(tick.mid);
  if (!Number.isFinite(timestampMs) || !Number.isFinite(mid) || mid <= 0) return current;
  const tickSeconds = Math.floor(timestampMs / 1000);
  const bucketTime = Math.floor(tickSeconds / candleSeconds) * candleSeconds as UTCTimestamp;
  const latest = current[current.length - 1];
  if (bucketTime < latest.time) return current;
  if (bucketTime === latest.time) {
    const updated = { ...latest, high: Math.max(latest.high, mid), low: Math.min(latest.low, mid), close: mid };
    return [...current.slice(0, -1), updated];
  }
  return [...current, { time: bucketTime, open: mid, high: mid, low: mid, close: mid }].slice(-500);
}
function ChartCanvas({ bars, chartType, indicators }: { bars: MarketBar[]; chartType: string; indicators: string[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<any>(null);
  const mainSeriesRef = useRef<any>(null);
  const overlaySeriesRef = useRef<any[]>([]);
  const previousBarsRef = useRef<MarketBar[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const chart = createChart(container, {
      width: Math.max(320, container.clientWidth),
      height: Math.max(240, container.clientHeight || 340),
      layout: { background: { type: ColorType.Solid, color: "#ffffff" }, textColor: "#8190a0", fontFamily: "Inter, Arial, sans-serif", fontSize: 11 },
      grid: { vertLines: { color: "#f0f3f6" }, horzLines: { color: "#edf1f4" } },
      rightPriceScale: { borderColor: "#e7edf2", scaleMargins: { top: 0.12, bottom: 0.12 } },
      timeScale: { borderColor: "#e7edf2", timeVisible: true, secondsVisible: false, rightOffset: 8, barSpacing: 8, minBarSpacing: 3 },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: "#9aabbc", style: 2 }, horzLine: { color: "#9aabbc", style: 2 } },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    });
    chartRef.current = chart;
    if (chartType === "Candles") {
      mainSeriesRef.current = chart.addSeries(CandlestickSeries, { upColor: "#0f9d75", downColor: "#d34b5a", borderVisible: false, wickUpColor: "#0f9d75", wickDownColor: "#d34b5a" });
    } else if (chartType === "Line") {
      mainSeriesRef.current = chart.addSeries(LineSeries, { color: "#0f9d75", lineWidth: 2, priceLineVisible: false });
    } else {
      mainSeriesRef.current = chart.addSeries(AreaSeries, { lineColor: "#0f9d75", topColor: "rgba(15,157,117,0.22)", bottomColor: "rgba(15,157,117,0.01)", lineWidth: 2, priceLineVisible: false });
    }

    const overlays: any[] = [];
    if (indicators.includes("SMA")) overlays.push({ kind: "SMA", series: chart.addSeries(LineSeries, { color: "#3478c8", lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }) });
    if (indicators.includes("EMA")) overlays.push({ kind: "EMA", series: chart.addSeries(LineSeries, { color: "#d49a35", lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }) });
    if (indicators.includes("Bollinger Bands")) {
      overlays.push({ kind: "BOLL_UPPER", series: chart.addSeries(LineSeries, { color: "#9b7ac8", lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }) });
      overlays.push({ kind: "BOLL_LOWER", series: chart.addSeries(LineSeries, { color: "#9b7ac8", lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }) });
    }
    overlaySeriesRef.current = overlays;
    previousBarsRef.current = [];
    const resize = () => chart.applyOptions({ width: Math.max(320, container.clientWidth), height: Math.max(240, container.clientHeight || 340) });
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(container);
    window.addEventListener("resize", resize);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", resize);
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      overlaySeriesRef.current = [];
      previousBarsRef.current = [];
    };
  }, [chartType, indicators]);

  useEffect(() => {
    const main = mainSeriesRef.current;
    if (!main || !bars.length) return;
    const previous = previousBarsRef.current;
    const unchangedPrefixLength = bars.length === previous.length ? Math.max(0, previous.length - 1) : previous.length;
    const sameHistory = previous.length > 0
      && bars.length >= previous.length
      && bars.length <= previous.length + 1
      && previous.slice(0, unchangedPrefixLength).every((bar, index) =>
        bars[index]?.time === bar.time
        && bars[index]?.open === bar.open
        && bars[index]?.high === bar.high
        && bars[index]?.low === bar.low
        && bars[index]?.close === bar.close
      );
    const latest = bars[bars.length - 1];
    const mainPoint = chartType === "Candles"
      ? { time: latest.time, open: latest.open, high: latest.high, low: latest.low, close: latest.close }
      : { time: latest.time, value: latest.close };
    if (sameHistory) main.update(mainPoint);
    else main.setData(chartType === "Candles"
      ? bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close }))
      : bars.map(({ time, close }) => ({ time, value: close })));

    for (const overlay of overlaySeriesRef.current) {
      if (overlay.kind === "SMA") {
        overlay.series.setData(bars.map((bar, index) => ({ time: bar.time, value: bars.slice(Math.max(0, index - 19), index + 1).reduce((sum, item) => sum + item.close, 0) / Math.min(index + 1, 20) })));
      } else if (overlay.kind === "EMA") {
        let ema = bars[0].close;
        overlay.series.setData(bars.map((bar, index) => { ema = index === 0 ? bar.close : bar.close * (2 / 21) + ema * (19 / 21); return { time: bar.time, value: ema }; }));
      } else {
        const bands = bars.map((bar, index) => {
          const windowBars = bars.slice(Math.max(0, index - 19), index + 1);
          const mean = windowBars.reduce((sum, item) => sum + item.close, 0) / windowBars.length;
          const variance = windowBars.reduce((sum, item) => sum + Math.pow(item.close - mean, 2), 0) / windowBars.length;
          const deviation = 2 * Math.sqrt(variance);
          return { time: bar.time, upper: mean + deviation, lower: mean - deviation };
        });
        overlay.series.setData(bands.map((item: any) => ({ time: item.time, value: overlay.kind === "BOLL_UPPER" ? item.upper : item.lower })));
      }
    }
    if (!previous.length) {
      const visibleBars = Math.min(90, bars.length);
      chartRef.current?.timeScale().setVisibleLogicalRange({
        from: Math.max(0, bars.length - visibleBars),
        to: bars.length + 8,
      });
    }
    previousBarsRef.current = bars;
  }, [bars, chartType, indicators]);

  return <div className="market-lightweight-chart" ref={containerRef} role="img" aria-label={chartType + " chart using provider candles with live updates when available."} />;
}
function ChartWorkspace({ instrument, onExpand, expanded, onSelectInstrument, watched, onToggleWatch }: { instrument: Instrument; onExpand: () => void; expanded: boolean; onSelectInstrument: (symbol: string) => void; watched: boolean; onToggleWatch: () => void }) {
  const [timeframe, setTimeframe] = useState("1H"), [chartType, setChartType] = useState("Candles"), [indicators, setIndicators] = useState<string[]>([]);
  const [bars, setBars] = useState<MarketBar[]>([]);
  const [quote, setQuote] = useState<MarketQuote | null>(null);
  const [dataStatus, setDataStatus] = useState<"loading" | "connected" | "error">("loading");
  const [dataMessage, setDataMessage] = useState("Loading verified market data…");
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState("Waiting for provider response");
  const [retryKey, setRetryKey] = useState(0);
  const latestTickRef = useRef<Record<string, unknown> | null>(null);
  const timeframes = instrument.category === "Forex" ? ["1m", "5m", "15m", "30m", "1H", "4H", "1D"] : ["1m", "5m", "15m", "30m", "1H", "4H", "1D", "1W", "1M"];
  const availableIndicators = ["SMA", "EMA", "Bollinger Bands"];

  useEffect(() => {
    let active = true;
    setBars([]);
    setDataStatus("loading");
    setDataMessage("Loading verified candles from the selected market-data provider…");

    const loadDirectBiQuoteHistory = async () => {
      if (instrument.category !== "Forex") throw new Error("The configured provider did not return chart history.");
      const intervalMap: Record<string, string> = {
        "1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m",
        "1H": "1h", "4H": "4h", "1D": "1d",
      };
      const providerInterval = intervalMap[timeframe];
      if (!providerInterval || !/^[A-Z]{6}$/.test(instrument.symbol)) {
        throw new Error("This Forex symbol or timeframe is not supported by the direct history fallback.");
      }
      const endpoint = new URL("https://biquote.io/api/" + instrument.symbol + "/ohlc");
      endpoint.searchParams.set("interval", providerInterval);
      endpoint.searchParams.set("limit", "300");
      let lastError: unknown;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const response = await fetch(endpoint.toString(), {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(10000),
          });
          const payload = await response.json().catch(() => null);
          if (!response.ok || !Array.isArray(payload?.bars)) {
            const message = typeof payload?.message === "string" ? payload.message : "BiQuote direct history is temporarily unavailable.";
            if ((response.status >= 500 || response.status === 429) && attempt === 0) {
              lastError = new Error(message);
              await new Promise((resolve) => window.setTimeout(resolve, 450));
              continue;
            }
            throw new Error(message);
          }
          const bars = payload.bars.map((item: Record<string, unknown>) => ({
            time: Math.floor(Date.parse(String(item.openTime)) / 1000),
            open: Number(item.open), high: Number(item.high), low: Number(item.low), close: Number(item.close), volume: null,
          })).filter((bar: { time: number; open: number; high: number; low: number; close: number }) =>
            Number.isFinite(bar.time) && [bar.open, bar.high, bar.low, bar.close].every(Number.isFinite)
          ).sort((a: { time: number }, b: { time: number }) => a.time - b.time);
          if (!bars.length) throw new Error("BiQuote returned no usable candles for this pair and timeframe.");
          return {
            bars,
            source: "BiQuote · Direct history fallback",
            receivedAt: new Date().toISOString(),
            note: "Indicative Forex candles retrieved directly from BiQuote after the secure backend request failed.",
          };
        } catch (error) {
          lastError = error;
          if (attempt === 0 && !(error instanceof Error && /HTTP 4\d\d/.test(error.message))) {
            await new Promise((resolve) => window.setTimeout(resolve, 450));
            continue;
          }
          break;
        }
      }
      throw lastError instanceof Error ? lastError : new Error("BiQuote history could not be reached.");
    };

    const loadHistory = async () => {
      const result = await supabase.functions.invoke("market-data", {
        body: { action: "time_series", symbol: instrument.symbol, interval: timeframe },
      });
      let historyData: any = !result.error && Array.isArray(result.data?.bars) ? result.data : null;
      if (!historyData && instrument.category === "Forex") {
        try {
          historyData = await loadDirectBiQuoteHistory();
        } catch (fallbackError) {
          if (!active) return;
          setBars([]);
          setDataStatus("error");
          const backendMessage = result.data?.error || result.error?.message;
          const fallbackMessage = fallbackError instanceof Error ? fallbackError.message : "Direct provider fallback failed.";
          setDataMessage("Secure market-data route and direct provider fallback both failed. " +
            (backendMessage ? "Backend: " + backendMessage + " " : "") + fallbackMessage);
          setDataSource("BiQuote · temporarily unavailable");
          return;
        }
      }
      if (!historyData) {
        if (!active) return;
        const response = result.error?.context as Response | undefined;
        const details = response ? await response.clone().json().catch(() => null) : null;
        setBars([]);
        setDataStatus("error");
        setDataMessage(details?.error || result.data?.error || result.error?.message || "No verified candles are available for this instrument.");
        setDataSource("Market-data provider unavailable");
        return;
      }
      if (!active) return;
      const nextBars = historyData.bars.map((bar: Record<string, unknown>) => ({
        time: Number(bar.time) as UTCTimestamp,
        open: Number(bar.open), high: Number(bar.high), low: Number(bar.low), close: Number(bar.close),
        volume: bar.volume === null ? null : Number(bar.volume),
      })).filter((bar: MarketBar) => Number.isFinite(bar.time) && Number.isFinite(bar.open) && Number.isFinite(bar.high) && Number.isFinite(bar.low) && Number.isFinite(bar.close))
        .sort((a: MarketBar, b: MarketBar) => a.time - b.time);
      setBars(nextBars);
      const bufferedTick = latestTickRef.current;
      if (bufferedTick && bufferedTick.symbol === instrument.symbol) {
        const secondsByTimeframe: Record<string, number> = { "1m": 60, "5m": 300, "15m": 900, "30m": 1800, "1H": 3600, "4H": 14400, "1D": 86400 };
        setBars((current) => mergeBiQuoteTickIntoBars(current, bufferedTick, secondsByTimeframe[timeframe] || 3600));
      }
      setDataStatus(nextBars.length ? "connected" : "error");
      setDataMessage(nextBars.length ? (historyData.note || "Verified historical candles received from " + (historyData.source || "the provider") + ".") : "The provider returned no usable candles for this instrument.");
      setDataSource(historyData.source || "Market data provider");
      setLastUpdated(historyData.receivedAt || new Date().toISOString());
    };
    void loadHistory();
    return () => { active = false; };
  }, [instrument.category, instrument.symbol, timeframe, retryKey]);

  useEffect(() => {
    if (instrument.category === "Forex") return;
    let active = true;
    const loadQuote = async () => {
      const { data, error } = await supabase.functions.invoke("market-data", { body: { action: "quote", symbol: instrument.symbol } });
      if (!active) return;
      if (error || !data?.quote) {
        const response = error?.context as Response | undefined;
        const details = response ? await response.clone().json().catch(() => null) : null;
        setQuote(null);
        setDataMessage(details?.error || data?.error || error?.message || "A current provider quote is not available.");
        return;
      }
      setQuote(data.quote as MarketQuote);
      setDataStatus("connected");
      setDataSource(data.source || data.quote.provider || "Market data provider");
      setDataMessage("Provider quote received. Check the timestamp for freshness.");
      setLastUpdated(data.receivedAt || new Date().toISOString());
    };
    void loadQuote();
    const timer = window.setInterval(() => { void loadQuote(); }, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [instrument.category, instrument.symbol]);

  const latestTickTimeRef = useRef(0);
  useEffect(() => {
    if (instrument.category !== "Forex") return;
    let active = true;
    latestTickTimeRef.current = 0;
    latestTickRef.current = null;
    const intervalSeconds: Record<string, number> = { "1m": 60, "5m": 300, "15m": 900, "30m": 1800, "1H": 3600, "4H": 14400, "1D": 86400 };
    const providerInterval = timeframe.toLowerCase();
    const candleSeconds = intervalSeconds[timeframe] || 3600;
    const connection = new HubConnectionBuilder()
      .withUrl("https://biquote.io/hubs/tick")
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    const receiveTick = (tick: Record<string, unknown>) => {
      if (!active || tick.symbol !== instrument.symbol) return;
      const timestamp = typeof tick.timestamp === "string" ? Date.parse(tick.timestamp)
        : typeof tick.timestamp === "number" ? (tick.timestamp > 1e12 ? tick.timestamp : tick.timestamp * 1000) : Number.NaN;
      if (!Number.isFinite(timestamp)) return;
      const tickSeconds = Math.floor(timestamp / 1000);
      if (tickSeconds < latestTickTimeRef.current) return;
      latestTickRef.current = tick;
      latestTickTimeRef.current = Math.max(latestTickTimeRef.current, tickSeconds);
      const mid = Number(tick.mid), bid = Number(tick.bid), ask = Number(tick.ask);
      if (!Number.isFinite(mid) || mid <= 0) return;
      const marketState = typeof tick.marketState === "string" ? tick.marketState : "open";
      const age = typeof tick.quoteAgeSeconds === "number" ? tick.quoteAgeSeconds : null;
      setQuote((current) => ({
        ...(current || { open: null, previousClose: null, change: null, volume: null }),
        close: mid,
        high: Number.isFinite(Number(tick.high)) ? Number(tick.high) : current?.high ?? null,
        low: Number.isFinite(Number(tick.low)) ? Number(tick.low) : current?.low ?? null,
        percentChange: marketState === "closed" ? null : Number.isFinite(Number(tick.dayDiffPercent)) ? Number(tick.dayDiffPercent) : null,
        datetime: typeof tick.timestamp === "string" ? tick.timestamp : null,
        timestamp: tickSeconds,
        exchange: "Forex", currency: "Indicative · BiQuote", isMarketOpen: marketState !== "closed",
        provider: "BiQuote", dataType: "Indicative live",
        bid: Number.isFinite(bid) ? bid : null, ask: Number.isFinite(ask) ? ask : null,
        spread: Number.isFinite(Number(tick.spread)) ? Number(tick.spread) : null,
        marketState, stale: tick.stale === true, quoteAgeSeconds: age,
        upstreamSource: typeof tick.source === "string" ? tick.source : null,
      }));
      setBars((current) => mergeBiQuoteTickIntoBars(current, tick, candleSeconds));
      setDataStatus("connected");
      setDataSource("BiQuote · Live stream");
      setDataMessage(tick.stale === true
        ? "The provider marked this quote as stale (" + (age ?? "unknown") + " seconds old)."
        : "Live indicative prices from BiQuote. These may differ from your broker.");
      if (Number.isFinite(timestamp)) setLastUpdated(new Date(timestamp).toISOString());
    };

    const receiveCandle = (candle: Record<string, unknown>) => {
      if (!active || candle.symbol !== instrument.symbol || String(candle.interval).toLowerCase() !== providerInterval) return;
      const timeMs = typeof candle.openTime === "string" ? Date.parse(candle.openTime) : Number.NaN;
      const time = (Number.isFinite(timeMs) ? Math.floor(timeMs / 1000) : Number.NaN) as UTCTimestamp;
      const open = Number(candle.open), high = Number(candle.high), low = Number(candle.low), close = Number(candle.close);
      if (!Number.isFinite(time) || ![open, high, low, close].every(Number.isFinite)) return;
      setBars((current) => {
        const next = [...current];
        const index = next.findIndex((bar) => bar.time === time);
        const completed = { time, open, high, low, close };
        if (index >= 0) next[index] = completed;
        else next.push(completed);
        next.sort((a, b) => a.time - b.time);
        return next.slice(-500);
      });
    };

    connection.on("ReceiveTick", receiveTick);
    connection.on("ReceiveCandle", receiveCandle);
    const subscribe = async () => {
      await connection.start();
      if (!active) return;
      await connection.invoke("Subscribe", [instrument.symbol]);
      await connection.invoke("SubscribeCandles", [instrument.symbol], providerInterval);
      const latest = await connection.invoke("GetLatestTick", instrument.symbol).catch(() => null);
      if (latest && active) receiveTick(latest as Record<string, unknown>);
    };
    void subscribe().catch(() => {
      if (active) setDataMessage("Live stream unavailable. Waiting to reconnect; no simulated prices are shown.");
    });
    connection.onreconnected(async () => {
      if (!active) return;
      try {
        await connection.invoke("Subscribe", [instrument.symbol]);
        await connection.invoke("SubscribeCandles", [instrument.symbol], providerInterval);
        const latest = await connection.invoke("GetLatestTick", instrument.symbol).catch(() => null);
        if (latest && active) receiveTick(latest as Record<string, unknown>);
      } catch {
        if (active) setDataMessage("Reconnecting to the live market feed…");
      }
    });
    return () => {
      active = false;
      connection.off("ReceiveTick", receiveTick);
      connection.off("ReceiveCandle", receiveCandle);
      void connection.stop();
    };
  }, [instrument.category, instrument.symbol, timeframe]);
  return (
    <section className={expanded ? "market-chart-workspace is-expanded" : "market-chart-workspace"}>
      {expanded && <button type="button" className="market-chart-exit-overlay" onClick={onExpand} aria-label="Exit wide chart">×</button>}
      <div className="market-chart-toolbar">
        <div className="market-chart-symbol"><InstrumentMark instrument={instrument} /><div><strong>{formatSymbol(instrument.symbol)}</strong><small>{instrument.name}</small></div>
          <button type="button" className={watched ? "market-star-button is-active" : "market-star-button"} onClick={onToggleWatch} aria-pressed={watched} aria-label={watched ? "Remove from watchlist" : "Add to watchlist"} title={watched ? "Remove from watchlist" : "Add to watchlist"}>{watched ? "★" : "☆"}</button>
        </div>
        <div className="market-chart-toolbar-actions"><span className={"market-data-state " + (dataStatus === "connected" ? "is-connected" : dataStatus === "error" ? "is-error" : "")}><i /> {dataStatus === "connected" ? (quote?.provider === "BiQuote" ? (quote.stale ? "Stale quote" : quote.marketState === "closed" ? "Market closed" : "Indicative live") : "Provider connected") : dataStatus === "loading" ? "Loading provider data" : "Data unavailable"}</span><button type="button" className="market-chart-expand" onClick={onExpand}>{expanded ? "Exit fullscreen" : "Fullscreen"} <span>⛶</span></button></div>
      </div>
      <div className="market-chart-quote-strip">
        <div><small>LAST PRICE</small><strong>{quote?.close === null || quote?.close === undefined ? "—" : quote.close.toLocaleString(undefined, { maximumFractionDigits: 8 })}</strong></div>
        <div><small>CHANGE</small><strong className={quote?.percentChange === null || quote?.percentChange === undefined ? "" : quote.percentChange >= 0 ? "market-positive" : "market-negative"}>{quote?.percentChange === null || quote?.percentChange === undefined ? "—" : (quote.percentChange > 0 ? "+" : "") + quote.percentChange.toFixed(2) + "%"}</strong></div>
        <div><small>DAY HIGH</small><strong>{quote?.high === null || quote?.high === undefined ? "—" : quote.high.toLocaleString(undefined, { maximumFractionDigits: 8 })}</strong></div>
        <div><small>DAY LOW</small><strong>{quote?.low === null || quote?.low === undefined ? "—" : quote.low.toLocaleString(undefined, { maximumFractionDigits: 8 })}</strong></div>
        {quote?.provider === "BiQuote" ? <><div className="market-bid-value"><small>BID</small><strong>{quote.bid == null ? "—" : quote.bid.toLocaleString(undefined, { maximumFractionDigits: 8 })}</strong></div><div className="market-ask-value"><small>ASK</small><strong>{quote.ask == null ? "—" : quote.ask.toLocaleString(undefined, { maximumFractionDigits: 8 })}</strong></div></> : <div><small>VOLUME</small><strong>{quote?.volume == null ? "—" : quote.volume.toLocaleString()}</strong></div>}
      </div>
      <div className="market-chart-controls">
        <div className="market-timeframes" aria-label="Chart timeframe">{timeframes.map((item) => <button key={item} type="button" className={timeframe === item ? "active" : ""} aria-pressed={timeframe === item} onClick={() => setTimeframe(item)}>{item}</button>)}</div>
        <div className="market-chart-types">{["Candles", "Line", "Area"].map((item) => <button key={item} type="button" className={chartType === item ? "active" : ""} aria-pressed={chartType===item} onClick={() => setChartType(item)}>{item}</button>)}</div>
      </div>
      <div className="market-chart-canvas">
        {bars.length ? <ChartCanvas bars={bars} chartType={chartType} indicators={indicators} /> : <div className="market-chart-data-empty"><strong>{dataStatus === "loading" ? "Connecting to market data…" : "No verified chart data available"}</strong><p>{dataMessage}</p><small>Chart candles are never generated or substituted with sample values.</small>{dataStatus === "error" && <button type="button" onClick={() => { setDataStatus("loading"); setDataMessage("Retrying the market-data connection…"); setRetryKey((value) => value + 1); }}>Retry chart data</button>}</div>}
      </div>
      <div className="market-indicator-row"><span>Overlays</span>{availableIndicators.map((item) => <button type="button" key={item} className={indicators.includes(item) ? "active" : ""} aria-pressed={indicators.includes(item)} onClick={() => setIndicators((current) => current.includes(item) ? current.filter((value) => value !== item) : [...current, item])}>{item}</button>)}</div>
      <div className="market-chart-footer-note"><span>Source: {dataSource}{quote?.provider === "BiQuote" ? " · Indicative prices" : ""}</span><span>{quote?.provider === "BiQuote" && quote.datetime ? "Provider time: " + new Date(quote.datetime).toLocaleTimeString() + (quote.quoteAgeSeconds == null ? "" : " · " + quote.quoteAgeSeconds + "s age") : lastUpdated ? "Last update: " + new Date(lastUpdated).toLocaleString() : "Waiting for provider response"}</span></div>
      <div className="market-chart-mobile-help">Tip: expand the chart for a distraction-free view. Use two fingers to zoom on touch screens.</div>
      <div className="market-chart-quick-pairs"><label htmlFor="market-chart-pair">Switch instrument</label><select id="market-chart-pair" value={instrument.symbol} onChange={(event) => onSelectInstrument(event.target.value)}>{instruments.map((item) => <option key={item.symbol} value={item.symbol}>{formatSymbol(item.symbol)} · {item.category}</option>)}</select></div>
    </section>
  );
}

export default function MarketWorkspace({ page, symbol, userId, onNavigate }: {
  page: MarketPage; symbol: string | null; userId: string; onNavigate: (path: string) => void;
}) {
  const [category, setCategory] = useState<"All" | MarketCategory>("All");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("name");
  const [watchlists, setWatchlists] = useState<WatchlistStore>(() => readWatchlists(userId));
  const [newListName, setNewListName] = useState("");
  const [showNewList, setShowNewList] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [activeInstrument, setActiveInstrument] = useState(symbol || "GBPUSD");
  const [analysisTab, setAnalysisTab] = useState("Technical");
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({});
  const activePage = page === "instrument" ? "charts" : page;
  const activeList = watchlists.lists[watchlists.active] || [];
  const selectedInstrument = instruments.find((item) => item.symbol === (symbol || activeInstrument)) || instruments[1];

  useEffect(() => {
    try { window.localStorage.setItem("yemzy-edge-watchlists:" + userId, JSON.stringify(watchlists)); }
    catch { /* Keep the current session usable when browser storage is unavailable. */ }
  }, [watchlists, userId]);

  useEffect(() => {
    if (symbol) setActiveInstrument(symbol);
  }, [symbol]);

  useEffect(() => {
    if (!expanded) return;
    const orientation = window.screen.orientation as ScreenOrientation & { unlock?: () => void };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setExpanded(false); orientation.unlock?.(); } };
    const onFullscreenChange = () => { if (!document.fullscreenElement) { setExpanded(false); orientation.unlock?.(); } };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.body.style.overflow = "";
    };
  }, [expanded]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const source = page === "watchlist" ? instruments.filter((item) => activeList.includes(item.symbol)) : instruments;
    return source.filter((item) => (category === "All" || item.category === category) &&
      (!term || item.symbol.toLowerCase().includes(term) || item.name.toLowerCase().includes(term) || item.category.toLowerCase().includes(term)))
      .sort((a, b) => sort === "symbol" ? a.symbol.localeCompare(b.symbol) : sort === "category" ? a.category.localeCompare(b.category) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name));
  }, [category, query, sort, page, activeList]);

  const quoteSymbols = useMemo(() => {
    const featured = ["EURUSD", "GBPUSD", "BTCUSD", "ETHUSD", "XAUUSD"];
    const requested = page === "overview"
      ? [...activeList.slice(0, 5), ...featured]
      : page === "watchlist" || page === "instruments"
        ? filtered.slice(0, 10).map((item) => item.symbol)
        : [];
    return [...new Set(requested)].slice(0, 10);
  }, [page, activeList, filtered]);
  const quoteSymbolsKey = quoteSymbols.join(",");

  useEffect(() => {
    if (!quoteSymbolsKey) return;
    let active = true;
    const refreshQuotes = async () => {
      const { data, error } = await supabase.functions.invoke("market-data", {
        body: { action: "quotes", symbols: quoteSymbolsKey.split(",") },
      });
      if (!active || error || !Array.isArray(data?.quotes)) return;
      const next: Record<string, MarketQuote> = {};
      data.quotes.forEach((item: { requestedSymbol: string; quote: MarketQuote }) => {
        next[item.requestedSymbol] = item.quote;
      });
      setQuotes((current) => ({ ...current, ...next }));
    };
    void refreshQuotes();
    const timer = window.setInterval(() => { void refreshQuotes(); }, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, [quoteSymbolsKey]);


  function toggleWatch(symbolToToggle: string) {
    setWatchlists((current) => {
      const currentList = current.lists[current.active] || [];
      const nextList = currentList.includes(symbolToToggle)
        ? currentList.filter((item) => item !== symbolToToggle)
        : [...currentList, symbolToToggle];
      return { ...current, lists: { ...current.lists, [current.active]: nextList } };
    });
  }

  function deleteActiveWatchlist() {
    const names = Object.keys(watchlists.lists);
    if (names.length <= 1) return;
    const nextName = names.find((name) => name !== watchlists.active) || names[0];
    const nextLists = { ...watchlists.lists };
    delete nextLists[watchlists.active];
    setWatchlists({ active: nextName, lists: nextLists });
  }

  function openInstrument(instrumentSymbol: string) {
    setActiveInstrument(instrumentSymbol);
    onNavigate("/markets/instrument/" + instrumentSymbol);
  }

  function goTo(next: MarketPage) {
    onNavigate(next === "overview" ? "/markets" : "/markets/" + next);
  }

  function createWatchlist() {
    const name = newListName.trim();
    if (!name) return;
    if (watchlists.lists[name]) { setWatchlists((current) => ({ ...current, active: name })); }
    else setWatchlists((current) => ({ active: name, lists: { ...current.lists, [name]: [] } }));
    setNewListName("");
    setShowNewList(false);
  }

  async function toggleExpanded() {
    const orientation = window.screen.orientation as ScreenOrientation & { lock?: (value: "landscape") => Promise<void>; unlock?: () => void };
    if (expanded) {
      setExpanded(false);
      orientation.unlock?.();
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      return;
    }
    const element = document.querySelector(".market-chart-workspace") as HTMLElement | null;
    if (!element) return;
    if (element.requestFullscreen) {
      try {
        await element.requestFullscreen();
        setExpanded(true);
        if (orientation.lock) await orientation.lock("landscape").catch(() => undefined);
        return;
      } catch { /* Use the CSS full-screen fallback below. */ }
    }
    setExpanded(true);
    if (orientation.lock) await orientation.lock("landscape").catch(() => undefined);
  }

  const chartSymbol = page === "instrument" ? (symbol || activeInstrument) : activeInstrument;
  const chartInstrument = instruments.find((item) => item.symbol === chartSymbol) || selectedInstrument;

  return (
    <section className="market-workspace">
      <div className="market-page-heading">
        <div><span className="section-kicker">YEMZY EDGE / MARKET</span><h1>Market</h1><p>Discover instruments, follow your watchlists and explore the markets.</p></div>
        <form className="market-global-search" onSubmit={(event) => { event.preventDefault(); const term = query.trim().toLowerCase(); if (!term) return; const match = instruments.find((item) => item.symbol.toLowerCase() === term || formatSymbol(item.symbol).toLowerCase() === term || item.name.toLowerCase().includes(term)); if (match) openInstrument(match.symbol); else { setCategory("All"); goTo("instruments"); } }}>
          <span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search all markets" placeholder="Search any market or symbol…" /><button type="submit">Search</button>
        </form>
        <div className="market-connection-pill"><i /> Forex: BiQuote · Other markets: setup pending</div>
      </div>
      <div className="market-layout">
        <nav className="market-section-nav" aria-label="Market navigation">
          <span className="market-nav-caption">MARKET WORKSPACE</span>
          {sections.map((item) => <button key={item.key} type="button" className={activePage === item.key ? "active" : ""} onClick={() => goTo(item.key)}>
            <span className="market-nav-icon" aria-hidden="true">{({overview:"⌂",watchlist:"☆",instruments:"▦",charts:"⌁",analysis:"⌖",events:"◷"} as Record<MarketPage, string>)[item.key]}</span>{item.label}
          </button>)}
          <div className="market-nav-note"><strong>Market data</strong><span>Forex · BiQuote indicative</span><small>Other asset classes require a configured Twelve Data key. Provider availability is shown per instrument.</small></div>
        </nav>
        <div className="market-content">

      {(page === "overview" || page === "instruments" || page === "watchlist") && (
        <>
          {page === "overview" && (
            <>
              <section className="market-welcome-panel">
                <div><span className="section-kicker">YOUR GLOBAL MARKET DESK</span><h2>See the market.<br /><em>Find your focus.</em></h2><p>Explore the instruments you follow and discover markets across multiple asset classes.</p></div>
                <div className="market-welcome-art"><span>FX</span><span>₿</span><span>◆</span><span>◈</span><span>Au</span></div>
              </section>
              <div className="market-section-title"><div><span className="section-kicker">EXPLORE ASSET CLASSES</span><h2>Markets at a glance</h2></div><span className="market-muted-label">Instrument directory · {instruments.length} listed</span></div>
              <div className="market-category-grid">
                {categories.filter((item) => item !== "All").map((item) => {
                  const count = instruments.filter((instrument) => instrument.category === item).length;
                  return <button type="button" className="market-category-card" key={item} onClick={() => { setCategory(item); goTo("instruments"); }}>
                    <span>{item === "Forex" ? "FX" : item === "Crypto" ? "₿" : item === "Stocks" ? "▥" : item === "Indices" ? "⌁" : "Au"}</span><strong>{item}</strong><small>{count} instruments in directory</small><b>Explore →</b>
                  </button>;
                })}
              </div>
              <div className="market-overview-columns">
                <section className="market-panel">
                  <div className="market-panel-heading"><div><span className="section-kicker">YOUR SELECTED INSTRUMENTS</span><h2>Watchlist preview</h2></div><button type="button" onClick={() => goTo("watchlist")}>View watchlist →</button></div>
                  {activeList.length ? activeList.slice(0, 5).map((symbolValue) => {
                    const item = instruments.find((instrument) => instrument.symbol === symbolValue);
                    return item ? <InstrumentRow key={item.symbol} instrument={item} watched quote={quotes[item.symbol]} onToggle={() => toggleWatch(item.symbol)} onOpen={() => openInstrument(item.symbol)} /> : null;
                  }) : <div className="market-empty-state"><strong>Your watchlist is ready.</strong><p>Add instruments from All Markets to follow them here.</p><button type="button" onClick={() => goTo("instruments")}>Browse instruments</button></div>}
                </section>
                <section className="market-panel market-movers-panel">
                  <div className="market-panel-heading"><div><span className="section-kicker">MARKET ACTIVITY</span><h2>Market movers</h2></div><span className="market-unavailable-tag">Awaiting data</span></div>
                  <div className="market-empty-state"><strong>Gainers and losers will appear here.</strong><p>Percentage changes and market rankings require a verified market-data feed. We won't invent price movements.</p></div>
                  <div className="market-movers-rows"><span>Top gainers <b>—</b></span><span>Top losers <b>—</b></span><span>Most active <b>—</b></span></div>
                </section>
              </div>
              <section className="market-panel">
                <div className="market-panel-heading"><div><span className="section-kicker">DISCOVER</span><h2>Popular instruments</h2></div><button type="button" onClick={() => goTo("instruments")}>Browse all markets →</button></div>
                <div className="market-instrument-list">{["EURUSD", "GBPUSD", "BTCUSD", "ETHUSD", "XAUUSD"].map((symbolValue) => {
                  const item = instruments.find((instrument) => instrument.symbol === symbolValue)!;
                  return <InstrumentRow key={item.symbol} instrument={item} watched={activeList.includes(item.symbol)} quote={quotes[item.symbol]} onToggle={() => toggleWatch(item.symbol)} onOpen={() => openInstrument(item.symbol)} />;
                })}</div>
              </section>
            </>
          )}

          {(page === "instruments" || page === "watchlist") && (
            <section className="market-panel market-directory-panel">
              <div className="market-panel-heading market-directory-heading"><div><span className="section-kicker">{page === "watchlist" ? "YOUR PERSONAL MARKET LISTS" : "INSTRUMENT DIRECTORY"}</span><h2>{page === "watchlist" ? "Your watchlist" : "Explore all markets"}</h2><p>{page === "watchlist" ? "Keep the instruments you want to monitor close." : "Search and browse instruments across supported asset classes."}</p></div>
                {page === "watchlist" && <button type="button" onClick={() => setShowNewList((value) => !value)}>+ New watchlist</button>}
              </div>
              {page === "watchlist" && (
                <>
                <div className="market-watchlist-controls">
                  <label>Watchlist <select value={watchlists.active} onChange={(event) => setWatchlists((current) => ({ ...current, active: event.target.value }))}>{Object.keys(watchlists.lists).map((name) => <option key={name}>{name}</option>)}</select><span className="market-watchlist-count">{activeList.length} instruments</span></label>
                  {Object.keys(watchlists.lists).length > 1 && <button type="button" className="market-delete-list" onClick={deleteActiveWatchlist}>Delete this list</button>}
                  {showNewList && <form onSubmit={(event) => { event.preventDefault(); createWatchlist(); }}><input value={newListName} onChange={(event) => setNewListName(event.target.value)} placeholder="Name your watchlist" maxLength={32} /><button type="submit" disabled={!newListName.trim()}>Create list</button></form>}
                </div>
                <p className="market-directory-footnote">Watchlists are saved on this device for now. Account-wide sync can be added with the future backend connection.</p>
                </>
              )}
              <div className="market-directory-tools">
                <label className="market-search-box"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search symbols, instruments or markets…" /></label>
                <select aria-label="Filter by market category" value={category} onChange={(event) => setCategory(event.target.value as "All" | MarketCategory)}>{categories.map((item) => <option key={item}>{item}</option>)}</select>
                <select aria-label="Sort instruments" value={sort} onChange={(event) => setSort(event.target.value)}><option value="name">Sort: Name</option><option value="symbol">Sort: Symbol</option><option value="category">Sort: Asset class</option></select>
              </div>
              <div className="market-category-pills">{categories.map((item) => <button type="button" key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}</button>)}</div>
              <div className="market-table-head"><span>Instrument</span><span>Asset class</span><span>Last price</span><span>24h change</span><span aria-label="Watchlist action">★</span></div>
              <div className="market-instrument-list">
                {filtered.map((item) => <InstrumentRow key={item.symbol} instrument={item} watched={activeList.includes(item.symbol)} quote={quotes[item.symbol]} onToggle={() => toggleWatch(item.symbol)} onOpen={() => openInstrument(item.symbol)} />)}
                {!filtered.length && <div className="market-empty-state"><strong>{page === "watchlist" ? "No instruments in this list yet." : "No matching instruments."}</strong><p>{page === "watchlist" ? "Browse All Markets and tap the star to add instruments." : "Try another symbol or category."}</p></div>}
              </div>
              <p className="market-directory-footnote">This is the initial instrument directory, not a promise of live provider coverage. Available symbols will be confirmed when the data provider is selected.</p>
            </section>
          )}
        </>
      )}

      {(page === "charts" || page === "instrument") && (
        <div className="market-chart-page">
          <div className="market-chart-page-heading"><div><span className="section-kicker">CHART WORKSPACE</span><h2>{page === "instrument" ? formatSymbol(chartInstrument.symbol) : "Explore price charts"}</h2><p>Chart history and quotes are requested from the connected market-data provider.</p></div>
            <button type="button" onClick={() => goTo("instruments")}>Find an instrument</button></div>
          <ChartWorkspace instrument={chartInstrument} expanded={expanded} onExpand={toggleExpanded} onSelectInstrument={openInstrument} watched={activeList.includes(chartInstrument.symbol)} onToggleWatch={() => toggleWatch(chartInstrument.symbol)} />
        </div>
      )}

      {page === "analysis" && (
        <section className="market-panel market-analysis-page">
          <div className="market-section-title"><div><span className="section-kicker">RESEARCH WORKSPACE</span><h2>Market analysis</h2><p>A structured place to study price behaviour and market context.</p></div><span className="market-unavailable-tag">Data not connected</span></div>
          <div className="market-analysis-tabs">{["Technical", "Fundamental", "Sentiment", "News"].map((item) => <button type="button" key={item} className={analysisTab === item ? "active" : ""} onClick={() => setAnalysisTab(item)}>{item}</button>)}</div>
          <div className="market-analysis-grid">
            {[
              ["Trend & structure", "Trend direction, swing structure and market context."],
              ["Support & resistance", "Areas of interest based on verified historical prices."],
              ["Volatility", "Range, volatility and changing market conditions."],
              ["Economic context", "Relevant macroeconomic releases and central-bank events."],
              ["Market sentiment", "Clearly sourced positioning and sentiment information."],
              ["AI-assisted research", "Evidence-linked explanations, never guaranteed signals."],
            ].map(([title, description]) => <article className="market-analysis-card" key={title}><span>◇</span><strong>{title}</strong><p>{description}</p><small>Prepared for future data connection</small></article>)}
          </div>
          <div className="market-analysis-disclaimer"><strong>{analysisTab} workspace</strong><p>{analysisTab === "Technical" ? "Chart patterns, market structure, support and resistance, indicators and multi-timeframe context will be built from verified historical candles." : analysisTab === "Fundamental" ? "Economic releases, central-bank decisions, company results and commodity fundamentals will be shown with their source and publication time." : analysisTab === "Sentiment" ? "Positioning, sentiment indicators and community measures will be displayed only when a credible source and methodology are available." : "Market headlines will include publisher, publication time, affected instruments and a direct source link."} No signals or predictions are being generated in this frontend preview.</p></div>
        </section>
      )}

      {page === "events" && (
        <section className="market-panel market-events-page">
          <div className="market-section-title"><div><span className="section-kicker">MARKET CONTEXT</span><h2>Events & market news</h2><p>Keep an eye on scheduled releases and developments that can affect markets.</p></div></div>
          <div className="market-event-grid">
            <article><span>◷</span><strong>Economic calendar</strong><p>Upcoming economic releases, central-bank decisions and event impact.</p><small>Calendar feed not connected</small></article>
            <article><span>▤</span><strong>Market news</strong><p>Relevant headlines with source, publication time and affected instruments.</p><small>News feed not connected</small></article>
            <article><span>◉</span><strong>Trading sessions</strong><p>Major market sessions and exchange trading hours, shown in your local time.</p><small>Session data not connected</small></article>
          </div>
          <div className="market-honesty-note">Events, headlines and session status will be sourced and timestamped. Nothing on this page is fabricated or presented as current information.</div>
        </section>
      )}
        </div>
      </div>
    </section>
  );
}
