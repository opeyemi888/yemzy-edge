import { useEffect, useMemo, useState } from "react";
import "../market.css";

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
const defaultWatchlists: WatchlistStore = { lists: { "My Watchlist": ["EURUSD", "GBPUSD", "BTCUSD", "XAUUSD"] }, active: "My Watchlist" };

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

function InstrumentRow({ instrument, watched, onToggle, onOpen }: {
  instrument: Instrument; watched: boolean; onToggle: () => void; onOpen: () => void;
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
      <span className="market-quote-placeholder"><strong>—</strong><small>Price unavailable</small></span>
      <span className="market-change-placeholder">—</span>
      <button type="button" className={watched ? "market-star-button is-active" : "market-star-button"}
        aria-label={watched ? "Remove from watchlist" : "Add to watchlist"} aria-pressed={watched} onClick={onToggle}>
        {watched ? "★" : "☆"}
      </button>
    </div>
  );
}

function CandlePreview({ timeframe }: { timeframe: string }) {
  const candles = Array.from({ length: 48 }, (_, index) => {
    const wave = Math.sin(index * 0.59) * 8 + Math.cos(index * 0.19) * 11 + index * 0.34;
    const open = 112 + wave + Math.sin(index * 1.31) * 4;
    const close = open + Math.sin(index * 1.77 + 0.4) * 7;
    const high = Math.max(open, close) + 2 + (index % 4) * 1.3;
    const low = Math.min(open, close) - 2 - (index % 3) * 1.2;
    return { open, close, high, low };
  });
  const min = Math.min(...candles.map((c) => c.low)) - 4;
  const max = Math.max(...candles.map((c) => c.high)) + 4;
  const y = (value: number) => 250 - ((value - min) / (max - min)) * 220;
  return (
    <svg className="market-candle-svg" viewBox="0 0 900 280" role="img" aria-label={"Illustrative candlestick chart preview on " + timeframe + " timeframe. This is not live market data."} preserveAspectRatio="none">
      {[30, 85, 140, 195, 250].map((line) => <g key={line}><line x1="0" x2="900" y1={line} y2={line} className="market-chart-gridline" /><text x="890" y={line - 5} textAnchor="end" className="market-chart-axis-label">{(max - ((line - 30) / 220) * (max - min)).toFixed(2)}</text></g>)}
      {candles.map((candle, index) => {
        const x = 18 + index * 18.2;
        const up = candle.close >= candle.open;
        const top = y(Math.max(candle.open, candle.close));
        const bodyHeight = Math.max(2, Math.abs(y(candle.open) - y(candle.close)));
        return <g key={index} className={up ? "market-candle-up" : "market-candle-down"}>
          <line x1={x + 5} x2={x + 5} y1={y(candle.high)} y2={y(candle.low)} stroke="currentColor" strokeWidth="1.4" />
          <rect x={x} y={top} width="10" height={bodyHeight} rx="1" fill="currentColor" />
        </g>;
      })}
    </svg>
  );
}

function ChartWorkspace({ instrument, onExpand, expanded, onSelectInstrument }: {
  instrument: Instrument; onExpand: () => void; expanded: boolean; onSelectInstrument: (symbol: string) => void;
}) {
  const [timeframe, setTimeframe] = useState("1H");
  const [chartType, setChartType] = useState("Candles");
  const [indicators, setIndicators] = useState<string[]>([]);
  const timeframes = ["1m", "5m", "15m", "30m", "1H", "4H", "1D", "1W", "1M"];
  const availableIndicators = ["SMA", "EMA", "RSI", "MACD", "Bollinger Bands"];
  return (
    <section className={expanded ? "market-chart-workspace is-expanded" : "market-chart-workspace"}>
      <div className="market-chart-toolbar">
        <div className="market-chart-symbol">
          <InstrumentMark instrument={instrument} />
          <div><strong>{formatSymbol(instrument.symbol)}</strong><small>{instrument.name}</small></div>
        </div>
        <div className="market-chart-toolbar-actions">
          <span className="market-data-state"><i /> No live feed</span>
          <button type="button" className="market-chart-expand" onClick={onExpand}>{expanded ? "Exit full screen" : "Expand chart"} <span>⛶</span></button>
        </div>
      </div>
      <div className="market-chart-quote-strip">
        <div><small>LAST PRICE</small><strong>—</strong></div>
        <div><small>24H CHANGE</small><strong>—</strong></div>
        <div><small>24H HIGH</small><strong>—</strong></div>
        <div><small>24H LOW</small><strong>—</strong></div>
        <div><small>VOLUME</small><strong>—</strong></div>
      </div>
      <div className="market-chart-controls">
        <div className="market-timeframes" aria-label="Chart timeframe">
          {timeframes.map((item) => <button key={item} type="button" className={timeframe === item ? "active" : ""} aria-pressed={timeframe === item} onClick={() => setTimeframe(item)}>{item}</button>)}
        </div>
        <div className="market-chart-types">
          {["Candles", "Line", "Area"].map((item) => <button key={item} type="button" className={chartType === item ? "active" : ""} onClick={() => setChartType(item)}>{item}</button>)}
        </div>
      </div>
      <div className="market-chart-canvas">
        <div className="market-chart-preview-label"><span>ILLUSTRATIVE PREVIEW</span><span>Not live market data</span></div>
        {chartType === "Candles" ? <CandlePreview timeframe={timeframe} /> : (
          <div className="market-non-candle-preview">
            <span>{chartType} chart preview</span>
            <p>Chart style controls are ready. Real historical data will populate this view after integration.</p>
          </div>
        )}
        <div className="market-chart-bottom-axis"><span>Earlier</span><span>Time →</span><span>Latest</span></div>
      </div>
      <div className="market-indicator-row">
        <span>Indicators</span>
        {availableIndicators.map((item) => <button type="button" key={item} className={indicators.includes(item) ? "active" : ""} aria-pressed={indicators.includes(item)}
          onClick={() => setIndicators((current) => current.includes(item) ? current.filter((value) => value !== item) : [...current, item])}>{item}</button>)}
      </div>
      <div className="market-chart-footer-note">
        <span>OHLC: — / — / — / —</span><span>Data connection not configured</span>
      </div>
      <div className="market-chart-mobile-help">For a wider chart, rotate your phone to landscape. Use Expand chart for a focused full-screen workspace.</div>
      <div className="market-chart-quick-pairs">
        <label htmlFor="market-chart-pair">Switch instrument</label>
        <select id="market-chart-pair" value={instrument.symbol} onChange={(event) => onSelectInstrument(event.target.value)}>
          {instruments.map((item) => <option key={item.symbol} value={item.symbol}>{formatSymbol(item.symbol)} · {item.category}</option>)}
        </select>
      </div>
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
  const activePage = page === "instrument" ? "charts" : page;
  const activeList = watchlists.lists[watchlists.active] || [];
  const selectedInstrument = instruments.find((item) => item.symbol === (symbol || activeInstrument)) || instruments[1];

  useEffect(() => {
    window.localStorage.setItem("yemzy-edge-watchlists:" + userId, JSON.stringify(watchlists));
  }, [watchlists, userId]);

  useEffect(() => {
    if (symbol) setActiveInstrument(symbol);
  }, [symbol]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const source = page === "watchlist" ? instruments.filter((item) => activeList.includes(item.symbol)) : instruments;
    return source.filter((item) => (category === "All" || item.category === category) &&
      (!term || item.symbol.toLowerCase().includes(term) || item.name.toLowerCase().includes(term) || item.category.toLowerCase().includes(term)))
      .sort((a, b) => sort === "symbol" ? a.symbol.localeCompare(b.symbol) : a.name.localeCompare(b.name));
  }, [category, query, sort, page, activeList]);

  function toggleWatch(symbolToToggle: string) {
    setWatchlists((current) => {
      const currentList = current.lists[current.active] || [];
      const nextList = currentList.includes(symbolToToggle)
        ? currentList.filter((item) => item !== symbolToToggle)
        : [...currentList, symbolToToggle];
      return { ...current, lists: { ...current.lists, [current.active]: nextList } };
    });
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
    const element = document.querySelector(".market-chart-workspace");
    if (!element || !element.requestFullscreen) return;
    try {
      await element.requestFullscreen();
      setExpanded(true);
      if (orientation.lock) await orientation.lock("landscape").catch(() => undefined);
    } catch {
      setExpanded(false);
    }
  }

  const chartSymbol = page === "instrument" ? (symbol || activeInstrument) : activeInstrument;
  const chartInstrument = instruments.find((item) => item.symbol === chartSymbol) || selectedInstrument;

  return (
    <section className="market-workspace">
      <div className="market-page-heading">
        <div><span className="section-kicker">YEMZY EDGE / MARKET</span><h1>Market</h1><p>Discover instruments, follow your watchlists and explore the markets.</p></div>
        <div className="market-connection-pill"><i /> Market data not connected</div>
      </div>
      <div className="market-layout">
        <nav className="market-section-nav" aria-label="Market navigation">
          <span className="market-nav-caption">MARKET WORKSPACE</span>
          {sections.map((item) => <button key={item.key} type="button" className={activePage === item.key ? "active" : ""} onClick={() => goTo(item.key)}>
            <span className="market-nav-icon" aria-hidden="true">{({overview:"⌂",watchlist:"☆",instruments:"▦",charts:"⌁",analysis:"⌖",events:"◷"} as Record<MarketPage, string>)[item.key]}</span>{item.label}
          </button>)}
          <div className="market-nav-note"><strong>Market data</strong><span>Not connected yet</span><small>Prices and live candles will appear after a licensed provider is connected.</small></div>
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
                    return item ? <InstrumentRow key={item.symbol} instrument={item} watched onToggle={() => toggleWatch(item.symbol)} onOpen={() => openInstrument(item.symbol)} /> : null;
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
                  return <InstrumentRow key={item.symbol} instrument={item} watched={activeList.includes(item.symbol)} onToggle={() => toggleWatch(item.symbol)} onOpen={() => openInstrument(item.symbol)} />;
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
                <div className="market-watchlist-controls">
                  <label>Watchlist <select value={watchlists.active} onChange={(event) => setWatchlists((current) => ({ ...current, active: event.target.value }))}>{Object.keys(watchlists.lists).map((name) => <option key={name}>{name}</option>)}</select></label>
                  {showNewList && <form onSubmit={(event) => { event.preventDefault(); createWatchlist(); }}><input value={newListName} onChange={(event) => setNewListName(event.target.value)} placeholder="Name your watchlist" maxLength={32} /><button type="submit" disabled={!newListName.trim()}>Create list</button></form>}
                </div>
              )}
              <div className="market-directory-tools">
                <label className="market-search-box"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search symbols, instruments or markets…" /></label>
                <select aria-label="Filter by market category" value={category} onChange={(event) => setCategory(event.target.value as "All" | MarketCategory)}>{categories.map((item) => <option key={item}>{item}</option>)}</select>
                <select aria-label="Sort instruments" value={sort} onChange={(event) => setSort(event.target.value)}><option value="name">Sort: Name</option><option value="symbol">Sort: Symbol</option></select>
              </div>
              <div className="market-category-pills">{categories.map((item) => <button type="button" key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}</button>)}</div>
              <div className="market-table-head"><span>Instrument</span><span>Asset class</span><span>Last price</span><span>24h change</span><span aria-label="Watchlist action">★</span></div>
              <div className="market-instrument-list">
                {filtered.map((item) => <InstrumentRow key={item.symbol} instrument={item} watched={activeList.includes(item.symbol)} onToggle={() => toggleWatch(item.symbol)} onOpen={() => openInstrument(item.symbol)} />)}
                {!filtered.length && <div className="market-empty-state"><strong>{page === "watchlist" ? "No instruments in this list yet." : "No matching instruments."}</strong><p>{page === "watchlist" ? "Browse All Markets and tap the star to add instruments." : "Try another symbol or category."}</p></div>}
              </div>
              <p className="market-directory-footnote">This is the initial instrument directory, not a promise of live provider coverage. Available symbols will be confirmed when the data provider is selected.</p>
            </section>
          )}
        </>
      )}

      {(page === "charts" || page === "instrument") && (
        <div className="market-chart-page">
          <div className="market-chart-page-heading"><div><span className="section-kicker">CHART WORKSPACE</span><h2>{page === "instrument" ? formatSymbol(chartInstrument.symbol) : "Explore price charts"}</h2><p>Chart controls are prepared for a future licensed market-data connection.</p></div>
            <button type="button" onClick={() => goTo("instruments")}>Find an instrument</button></div>
          <ChartWorkspace instrument={chartInstrument} expanded={expanded} onExpand={toggleExpanded} onSelectInstrument={openInstrument} />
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
          <div className="market-analysis-disclaimer"><strong>{analysisTab} workspace</strong><p>Analysis tools will only produce market-specific results after verified data sources are connected. No signals or predictions are being generated in this frontend preview.</p></div>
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
