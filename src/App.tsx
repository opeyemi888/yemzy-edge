import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import EdgeBrand from "./components/EdgeBrand";
import AddTradeJournal from "./components/AddTradeJournal";
import TradeHistory from "./components/TradeHistory";
import TradingCalendar from "./components/TradingCalendar";
import MarketWorkspace from "./components/MarketWorkspace";
import TradingPlans from "./components/TradingPlans";
import Companion from "./components/Companion";
import BacktestingWorkspace from "./components/BacktestingWorkspace";
import AndroidReleaseNotice from "./components/AndroidReleaseNotice";

type AuthMode = "login" | "signup" | "recovery";
type Section = "Home" | "Markets" | "Companion" | "Plans" | "Journal" | "Backtesting" | "More";

const inspirations = [
  { title: "Every day is a new beginning.", meaning: "A new sunrise brings another opportunity to learn, improve and grow.", image: "https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1200&q=85", alt: "Golden sunrise over a peaceful landscape" },
  { title: "Progress is a journey.", meaning: "The road ahead may be long, but every patient step moves you forward.", image: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=85", alt: "Open landscape stretching into the distance" },
  { title: "Rise above the noise.", meaning: "Keep your vision clear and your courage stronger than the distractions around you.", image: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=85", alt: "Majestic mountain peaks above the clouds" },
  { title: "Find your balance.", meaning: "A calm mind and a steady pace help you make thoughtful decisions.", image: "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1200&q=85", alt: "Calm ocean meeting the horizon" },
  { title: "See the bigger picture.", meaning: "Step back, gain perspective and remember that one moment never defines the whole journey.", image: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1200&q=85", alt: "Still lake reflecting distant mountains" },
  { title: "Let hope find a way.", meaning: "Even when the path feels unclear, a little light can help you find your direction.", image: "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85", alt: "Sunlight filtering through a green forest" },
  { title: "Growth takes time.", meaning: "Like a flower, meaningful progress needs patience, care and room to bloom.", image: "https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=1200&q=85", alt: "Flowers blooming in soft natural light" },
  { title: "Keep your light shining.", meaning: "You can become a source of direction and encouragement, even in uncertain moments.", image: "https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=1200&q=85", alt: "Warm sunlight over a wide open landscape" },
  { title: "Strong roots, steady growth.", meaning: "Build your foundations with good habits, patience and values that last.", image: "https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=1200&q=85", alt: "Tall trees rooted in a peaceful woodland" },
  { title: "Change can be beautiful.", meaning: "Every new chapter gives you a chance to learn, adapt and become more than before.", image: "https://images.unsplash.com/photo-1473448912268-2022ce9509d8?auto=format&fit=crop&w=1200&q=85", alt: "A woodland path in changing light" },
  { title: "Determination reaches heights.", meaning: "Big goals are reached through small decisions repeated with commitment.", image: "https://images.unsplash.com/photo-1454496522488-7a8e488e8606?auto=format&fit=crop&w=1200&q=85", alt: "Snow-covered mountain summit" },
  { title: "Make room for stillness.", meaning: "Quiet moments can restore your focus and help you hear what matters.", image: "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=85", alt: "Peaceful lake and mountain scenery" },
  { title: "There is a way forward.", meaning: "Challenges are part of the journey; patience and courage help you cross them.", image: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1200&q=85", alt: "A path leading through a quiet forest" },
  { title: "Even the night holds wonder.", meaning: "Difficult seasons do not erase possibility. Keep faith in what can still unfold.", image: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1200&q=85", alt: "Stars shining across a deep night sky" },
  { title: "Be grateful. Keep becoming.", meaning: "Appreciate how far you have come while staying open to all you can still become.", image: "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1200&q=85", alt: "Soft golden light across the horizon" },
];

function greetingForNow() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const navigation: { label: Section; icon: string }[] = [
  { label: "Home", icon: "⌂" },
  { label: "Markets", icon: "⌁" },
  { label: "Companion", icon: "✦" },
  { label: "Plans", icon: "▤" },
  { label: "Journal", icon: "▧" },
  { label: "Backtesting", icon: "◷" },
  { label: "More", icon: "•••" },
];

function ComingSoon({ section, onHome }: { section: Section; onHome: () => void }) {
  const title = section === "More" ? "More tools are on the way." : `${section} is coming soon.`;
  return (
    <section className="coming-page">
      <div className="coming-icon">✦</div>
      <span className="section-kicker">YEMZY EDGE / IN DEVELOPMENT</span>
      <h1>{title}</h1>
      <p>We're building this part of your trading workspace carefully. It will appear here when it's ready.</p>
      {section === "More" && (
        <div className="coming-list">
          {["Account profile", "Settings", "Notifications", "Security & privacy", "Help & support", "About YEMZY EDGE", "Discipline", "Performance analytics", "Trading psychology"].map((item) => (
            <div className="coming-list-item" key={item}><span>{item}</span><span>Coming soon</span></div>
          ))}
        </div>
      )}
      <button className="back-home" type="button" onClick={onHome}>← Back to Home</button>
    </section>
  );
}


type JournalPageKey = "overview" | "add" | "calendar" | "history" | "reviews" | "integrations";

type MarketPageKey = "overview" | "watchlist" | "instruments" | "charts" | "analysis" | "events" | "instrument";
type EdgeRoute = { active: Section; journalPage: JournalPageKey; marketPage?: MarketPageKey; marketSymbol?: string | null };

function routeFromPath(pathname: string): EdgeRoute {
  const basePath = import.meta.env.BASE_URL.endsWith("/")
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  const relativePath = pathname.startsWith(basePath)
    ? pathname.slice(basePath.length)
    : pathname.replace(/^\/+/, "");
  const segments = relativePath.split("/").filter(Boolean);
  const section = segments[0]?.toLowerCase();

  if (section === "markets") {
    const requestedPage = segments[1] as MarketPageKey | undefined;
    const pages: MarketPageKey[] = ["watchlist", "instruments", "charts", "analysis", "events"];
    if (requestedPage === "instrument") {
      const symbol = segments[2]?.toUpperCase() || null;
      return { active: "Markets", journalPage: "overview", marketPage: "instrument", marketSymbol: symbol };
    }
    return { active: "Markets", journalPage: "overview", marketPage: requestedPage && pages.includes(requestedPage) ? requestedPage : "overview", marketSymbol: null };
  }
  if (section === "journal") {
    const requestedPage = segments[1] as JournalPageKey | undefined;
    const pages: JournalPageKey[] = ["add", "calendar", "history", "reviews", "integrations"];
    return { active: "Journal", journalPage: requestedPage && pages.includes(requestedPage) ? requestedPage : "overview" };
  }
  if (section === "companion") return { active: "Companion", journalPage: "overview" };
  if (section === "backtesting") return { active: "Backtesting", journalPage: "overview" };
  if (section === "plans") return { active: "Plans", journalPage: "overview" };
  if (section === "more") return { active: "More", journalPage: "overview" };
  return { active: "Home", journalPage: "overview" };
}

function getInitialPath(): string {
  const fallbackRoute = new URLSearchParams(window.location.search).get("__edge_route");
  if (fallbackRoute) {
    const basePath = import.meta.env.BASE_URL.endsWith("/")
      ? import.meta.env.BASE_URL
      : `${import.meta.env.BASE_URL}/`;
    const restoredPath = `${basePath}${fallbackRoute.replace(/^\/+/, "")}`;
    window.history.replaceState({}, "", restoredPath);
  }
  return window.location.pathname;
}

function JournalWorkspace({ page, onNavigate, onBack }: {
  page: JournalPageKey;
  onNavigate: (next: JournalPageKey) => void;
  onBack: () => void;
}) {
  const [editingTradeId, setEditingTradeId] = useState<string | null>(null);
  const cards: { key: JournalPageKey; icon: string; title: string; description: string; status: string }[] = [
    { key: "add", icon: "+", title: "Add Journal", description: "Record a trade, explain your decisions and learn from the experience.", status: "Start a journal entry" },
    { key: "calendar", icon: "▦", title: "Trading Calendar", description: "See your daily trading outcomes in a clear calendar.", status: "Open calendar" },
    { key: "history", icon: "↺", title: "Trade History", description: "Find, filter and revisit your recorded trades.", status: "Open trade history" },
    { key: "reviews", icon: "✎", title: "Trade Reviews", description: "Revisit your execution, mistakes and lessons learned.", status: "Coming soon" },
    { key: "integrations", icon: "⇄", title: "Broker Integrations", description: "Connect supported brokers and exchanges in a future release.", status: "Planned for later" },
  ];

  if (page !== "overview") {
    const selected = cards.find((card) => card.key === page);
    const isAdd = page === "add";
    return (
      <section className="journal-subpage">
        <button className="journal-back-link" type="button" onClick={onBack}>← Back to Trading Journal</button>
        <span className="section-kicker">YEMZY EDGE / TRADING JOURNAL</span>
        <div className="journal-subpage-icon">{selected?.icon || "✦"}</div>
        <h1>{isAdd ? "Start a new trade journal." : selected?.title || "Trading Journal"}</h1>
        <p>{isAdd
          ? "Take your time. Capture what you saw, why you acted, how you managed the trade and what you learned."
          : selected?.description || "This journal workspace is being prepared."}</p>
        {isAdd ? (
          <AddTradeJournal tradeId={editingTradeId} onBack={() => { setEditingTradeId(null); onBack(); }} />
        ) : page === "calendar" ? (
          <TradingCalendar onAdd={() => { setEditingTradeId(null); onNavigate("add"); }} onEdit={(id) => { setEditingTradeId(id); onNavigate("add"); }} />
        ) : page === "history" ? (
          <TradeHistory onAdd={() => { setEditingTradeId(null); onNavigate("add"); }} onEdit={(id) => { setEditingTradeId(id); onNavigate("add"); }} />
        ) : (
          <>
            <div className="journal-coming-panel">
              <span className="journal-coming-mark">✦</span>
              <strong>This journal space is coming next.</strong>
              <span>We're building it around genuine trade records, not sample data.</span>
            </div>
            <button className="journal-primary-button" type="button" onClick={onBack}>Return to Journal</button>
          </>
        )}
      </section>
    );
  }

  return (
    <section className="journal-page">
      <div className="journal-page-heading">
        <div>
          <span className="section-kicker">YOUR TRADING RECORDS</span>
          <h1>Trading Journal</h1>
          <p>A thoughtful space to record trades, review decisions and improve with every experience.</p>
        </div>
        <span className="journal-private-label"><i /> Your private workspace</span>
      </div>
      <div className="journal-welcome-strip">
        <div className="journal-welcome-icon">▧</div>
        <div><strong>Every trade has something to teach you.</strong><p>Record the details. Be honest about your decisions. Learn from the outcome.</p></div>
      </div>
      <div className="journal-section-heading"><div><span className="section-kicker">JOURNAL WORKSPACE</span><h2>What would you like to do?</h2></div></div>
      <div className="journal-card-grid">
        {cards.map((card) => (
          <button className={card.key === "add" ? "journal-action-card journal-add-card" : "journal-action-card"} type="button" key={card.key} onClick={() => onNavigate(card.key)}>
            <span className="journal-card-icon">{card.icon}</span>
            <span className="journal-card-arrow">↗</span>
            <strong>{card.title}</strong>
            <span className="journal-card-description">{card.description}</span>
            <span className="journal-card-status">{card.status}</span>
          </button>
        ))}
      </div>
      <div className="journal-honesty-note"><span>◇</span><p>Your journal starts empty. EDGE will only display trades, results and insights that you actually record.</p></div>
    </section>
  );
}

function PerformanceChart() {
  const ranges = ["1D", "1W", "1M", "3M", "6M", "1Y", "ALL"];
  const [range, setRange] = useState("1M");

  return (
    <section className="performance-panel" aria-labelledby="performance-title">
      <div className="performance-heading">
        <div>
          <span className="section-kicker">YOUR PERFORMANCE</span>
          <h2 id="performance-title">Trading performance</h2>
          <p>Your progress, measured over time.</p>
        </div>
        <span className="performance-period-label">EQUITY OVERVIEW</span>
      </div>
      <div className="performance-summary">
        <div className="performance-metrics">
          <div className="performance-metric">
            <span className="performance-metric-label">Net profit / loss</span>
            <strong>—</strong>
            <span className="performance-helper">Waiting for closed trades</span>
          </div>
          <div className="performance-metric">
            <span className="performance-metric-label">Percentage return</span>
            <strong>—</strong>
            <span className="performance-helper">Based on recorded account results</span>
          </div>
        </div>
        <div className="performance-range" aria-label="Performance time range">
          {ranges.map((item) => (
            <button key={item} type="button" className={range === item ? "active" : ""} aria-pressed={range === item} onClick={() => setRange(item)}>
              {item}
            </button>
          ))}
        </div>
      </div>
      <div className="performance-chart" role="img" aria-label={`Empty trading performance chart for the selected ${range} period. No trading data has been recorded yet.`}>
        <svg className="chart-grid" viewBox="0 0 900 210" preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" y1="25" x2="900" y2="25" />
          <line x1="0" y1="78" x2="900" y2="78" />
          <line x1="0" y1="131" x2="900" y2="131" />
          <line x1="0" y1="184" x2="900" y2="184" />
          <line className="chart-baseline" x1="0" y1="209" x2="900" y2="209" />
        </svg>
        <div className="chart-empty-state">
          <span className="chart-empty-icon">↗</span>
          <strong>Your performance chart will grow here.</strong>
          <p>Record trades in your journal to see your real equity curve and progress.</p>
          <span className="chart-selected-range">{range} · No data yet</span>
        </div>
      </div>
      <div className="performance-chart-footer">
        <span><i className="chart-legend-dot" /> Account performance</span>
        <span>Real records only</span>
      </div>
    </section>
  );
}

function Dashboard({ session, onLogout, route, onNavigateRoute }: { session: Session; onLogout: () => void; route: EdgeRoute; onNavigateRoute: (path: string) => void }) {
  const { active, journalPage } = route;
  const marketPage = route.marketPage || "overview";
  const marketSymbol = route.marketSymbol || null;
  const [menuOpen, setMenuOpen] = useState(false);
  const [inspirationIndex, setInspirationIndex] = useState(0);
  const inspirationInitialized = useRef(false);
  useEffect(() => {
    if (inspirationInitialized.current) return;
    inspirationInitialized.current = true;
    const key = "yemzy-edge-inspiration:" + session.user.id;
    const indexKey = key + ":index";
    const loginKey = key + ":last-login";
    const currentLogin = session.user.last_sign_in_at || session.user.created_at;
    const previousLogin = window.localStorage.getItem(loginKey);
    const storedIndex = Number(window.localStorage.getItem(indexKey));
    const hasStoredIndex = Number.isInteger(storedIndex) && storedIndex >= 0 && storedIndex < inspirations.length;
    const next = previousLogin === currentLogin && hasStoredIndex
      ? storedIndex
      : previousLogin === null || !hasStoredIndex
        ? 0
        : (storedIndex + 1) % inspirations.length;
    setInspirationIndex(next);
    window.localStorage.setItem(indexKey, String(next));
    window.localStorage.setItem(loginKey, currentLogin);
  }, [session.user.id]);
  const inspiration = inspirations[inspirationIndex];
  const greeting = greetingForNow();
  const metadataName = session.user.user_metadata?.full_name;
  const firstName = typeof metadataName === "string" && metadataName.trim()
    ? metadataName.trim().split(/\s+/)[0]
    : session.user.email?.split("@")[0] || "Trader";

  function selectSection(section: Section) {
    const paths: Record<Section, string> = { Home: "/", Markets: "/markets", Companion: "/companion", Plans: "/plans", Journal: "/journal", Backtesting: "/backtesting", More: "/more" };
    onNavigateRoute(paths[section]);
  }

  function selectJournalPage(page: JournalPageKey) {
    onNavigateRoute(page === "overview" ? "/journal" : `/journal/${page}`);
  }

  return (
    <main className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <EdgeBrand />
        <div className="sidebar-caption">YOUR WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <button key={item.label} className={active === item.label ? "nav-item active" : "nav-item"} onClick={() => selectSection(item.label)} type="button">
              <span className="nav-icon">{item.icon}</span><span>{item.label}</span>
              {item.label !== "Home" && item.label !== "Journal" && item.label !== "Backtesting" && <small>Coming soon</small>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-status"><span className="status-dot" /> Workspace ready</div>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="topbar-mobile-brand"><EdgeBrand compact /></div>
          <div className="topbar-context"><span className="status-dot" /> PERSONAL TRADING WORKSPACE</div>
          <div className="topbar-actions">
            <div className="profile-chip"><span className="profile-avatar">{firstName.slice(0, 1).toUpperCase()}</span><span>{firstName}</span></div>
            <button
              className={menuOpen ? "menu-toggle open" : "menu-toggle"}
              type="button"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="edge-side-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span /><span /><span />
            </button>
          </div>
        </header>

        {menuOpen && (
          <>
            <button
              className="edge-drawer-backdrop"
              type="button"
              aria-label="Close menu"
              onClick={() => setMenuOpen(false)}
            />
            <aside
              className="edge-side-drawer"
              id="edge-side-menu"
              role="dialog"
              aria-modal="true"
              aria-label="YEMZY EDGE menu"
            >
              <div className="edge-drawer-header">
                <div className="edge-drawer-brand">
                  <EdgeBrand compact />
                  <div><strong>YEMZY EDGE</strong><small>Your trading workspace</small></div>
                </div>
                <button className="edge-drawer-close" type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)}>×</button>
              </div>

              <div className="edge-drawer-user">
                <span className="profile-avatar">{firstName.slice(0, 1).toUpperCase()}</span>
                <div><strong>{firstName}</strong><small>{session.user.email}</small></div>
              </div>

              <section className="edge-drawer-section">
                <h2>YOUR WORKSPACE</h2>
                <nav className="edge-drawer-nav" aria-label="Workspace navigation">
                  {navigation.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      className={active === item.label ? "edge-drawer-item active" : "edge-drawer-item"}
                      onClick={() => { selectSection(item.label); setMenuOpen(false); }}
                    >
                      <span className="edge-drawer-item-icon">{item.icon}</span>
                      <span>{item.label}</span>
                      {item.label !== "Home" && item.label !== "Journal" && item.label !== "Backtesting" && <small>Coming soon</small>}
                    </button>
                  ))}
                </nav>
              </section>

              <section className="edge-drawer-section">
                <h2>ACCOUNT &amp; SUPPORT</h2>
                <button className="edge-drawer-item" type="button" onClick={() => { selectSection("More"); setMenuOpen(false); }}>
                  <span className="edge-drawer-item-icon">◎</span><span>Account profile</span>
                </button>
                <button className="edge-drawer-item" type="button" onClick={() => { selectSection("More"); setMenuOpen(false); }}>
                  <span className="edge-drawer-item-icon">⚙</span><span>Settings</span>
                </button>
                <button className="edge-drawer-item" type="button" onClick={() => { selectSection("More"); setMenuOpen(false); }}>
                  <span className="edge-drawer-item-icon">♧</span><span>Notifications</span>
                </button>
                <button className="edge-drawer-item" type="button" onClick={() => { selectSection("More"); setMenuOpen(false); }}>
                  <span className="edge-drawer-item-icon">◇</span><span>Security &amp; privacy</span>
                </button>
                <button className="edge-drawer-item" type="button" onClick={() => { selectSection("More"); setMenuOpen(false); }}>
                  <span className="edge-drawer-item-icon">?</span><span>Help &amp; support</span>
                </button>
                <button className="edge-drawer-item" type="button" onClick={() => { selectSection("More"); setMenuOpen(false); }}>
                  <span className="edge-drawer-item-icon">✦</span><span>About YEMZY EDGE</span>
                </button>
              </section>

              <div className="edge-drawer-bottom">
                <button className="edge-drawer-switch" type="button" onClick={onLogout}>⇄ <span>Switch account</span></button>
                <button className="edge-drawer-logout" type="button" onClick={onLogout}>↗ <span>Log out</span></button>
              </div>
            </aside>
          </>
        )}

        {active === "Backtesting" ? (
          <div className="dashboard-content"><BacktestingWorkspace /></div>
        ) : active === "Journal" ? (
          <div className="dashboard-content"><JournalWorkspace page={journalPage} onNavigate={selectJournalPage} onBack={() => selectJournalPage("overview")} /></div>
        ) : active === "Plans" ? (
          <div className="dashboard-content"><TradingPlans userId={session.user.id} /></div>
        ) : active === "Companion" ? (
          <div className="dashboard-content"><Companion userId={session.user.id} /></div>
        ) : active === "Markets" ? (
          <div className="dashboard-content"><MarketWorkspace page={marketPage} symbol={marketSymbol} userId={session.user.id} onNavigate={onNavigateRoute} /></div>
        ) : active === "Home" ? (
          <div className="dashboard-content">
            <div className="home-heading">
              <div>
                <span className="section-kicker">YOUR EDGE STARTS HERE</span>
                <h1>Your trading workspace.</h1>
                <p>A clear space to plan, learn and trade with intention.</p>
              </div>
              <div className="date-chip"><span className="date-dot" /> Your workspace</div>
            </div>

            <section className="welcome-card">
              <div className="welcome-copy">
                <span className="welcome-label">CLARITY. CONTROL. CONSISTENCY.</span>
                <h2>{greeting},<br /><em>{firstName}.</em></h2>
                <p>Every session is a fresh opportunity to think clearly, stay disciplined and keep growing.</p>
                <span className="welcome-signoff">YOUR JOURNEY. YOUR EDGE.</span>
              </div>
              <div className="welcome-visual" aria-label={inspiration.alt}>
                <img src={inspiration.image} alt="" />
                <div className="welcome-inspiration">
                  <span className="inspiration-index">DAILY INSPIRATION · {String(inspirationIndex + 1).padStart(2, "0")} / 15</span>
                  <strong>{inspiration.title}</strong>
                  <p>{inspiration.meaning}</p>
                </div>
              </div>
            </section>

            <section className="dashboard-stats" aria-label="Trading summary">
              <article className="dashboard-stat"><span>NET PROFIT / LOSS</span><strong>—</strong><small>Awaiting recorded trades</small></article>
              <article className="dashboard-stat"><span>WIN RATE</span><strong>—</strong><small>Available after closed trades</small></article>
              <article className="dashboard-stat"><span>RECORDED TRADES</span><strong>—</strong><small>Connect your journal to populate</small></article>
            </section>

            <PerformanceChart />

            <section className="market-overview-panel">
              <div className="activity-heading"><div><span className="section-kicker">MARKET OVERVIEW</span><h2>Your watchlist</h2></div><span className="quiet-pill">Awaiting market data</span></div>
              <div className="market-empty"><span className="market-empty-icon">⌁</span><div><strong>Your selected markets will appear here.</strong><p>Connect a watchlist to add instruments and build a focused market view. Live prices will only appear when a real market-data connection is available.</p></div></div>
            </section>

            <div className="home-section-title">
              <div><span className="section-kicker">YOUR WORKSPACE</span><h2>Pick up where you left off</h2></div>
            </div>
            <div className="workspace-grid">
              <button className="workspace-card plan-card" type="button" onClick={() => selectSection("Plans")}>
                <span className="workspace-icon">▤</span><span className="card-arrow">↗</span>
                <strong>Trading plans</strong><span className="workspace-description">Create a clear plan before your next trade.</span>
                <span className="workspace-state">Open trading plans</span>
              </button>
              <button className="workspace-card companion-home-card" type="button" onClick={() => selectSection("Companion")}>
                <span className="workspace-icon">✦</span><span className="card-arrow">↗</span>
                <strong>Trading Companion</strong><span className="workspace-description">Build your own interactive checklist and activate it before analysis.</span>
                <span className="workspace-state">Open Companion Studio</span>
              </button>
              <button className="workspace-card backtesting-home-card" type="button" onClick={() => selectSection("Backtesting")}>
                <span className="workspace-icon">◷</span><span className="card-arrow">↗</span>
                <strong>Backtesting</strong><span className="workspace-description">Replay historical market data and test your trading decisions.</span>
                <span className="workspace-state">Open Backtesting workspace</span>
              </button>
              <button className="workspace-card market-card" type="button" onClick={() => selectSection("Markets")}>
                <span className="workspace-icon">⌁</span><span className="card-arrow">↗</span>
                <strong>Explore markets</strong><span className="workspace-description">Your market charts and analysis will live here.</span>
                <span className="workspace-state">Coming soon</span>
              </button>
              <button className="workspace-card journal-card" type="button" onClick={() => selectSection("Journal")}>
                <span className="workspace-icon">▧</span><span className="card-arrow">↗</span>
                <strong>Trading journal</strong><span className="workspace-description">Record your trades, decisions and lessons.</span>
                <span className="workspace-state">Open journal</span>
              </button>
            </div>

            <section className="activity-panel">
              <div className="activity-heading"><div><span className="section-kicker">YOUR PROGRESS</span><h2>Recent activity</h2></div><span className="quiet-pill">No activity yet</span></div>
              <div className="empty-activity"><span className="empty-symbol">⌁</span><div><strong>Your trading story starts here.</strong><p>When you begin using EDGE tools, your recent activity will appear here. No sample trades or made-up performance figures.</p></div></div>
            </section>
            <footer className="dashboard-footer"><span>© {new Date().getFullYear()} YEMZY TECHNOLOGY</span><a className="android-download-link" href={`${import.meta.env.BASE_URL}download/`}>Download Android app</a><span>Built for deliberate traders.</span></footer>
          </div>
        ) : (
          <div className="dashboard-content"><ComingSoon section={active} onHome={() => selectSection("Home")} /></div>
        )}
      </div>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {navigation.map((item) => (
          <button key={item.label} type="button" className={active === item.label ? "mobile-nav-item active" : "mobile-nav-item"} onClick={() => selectSection(item.label)}>
            <span className="mobile-nav-icon">{item.icon}</span><span>{item.label}</span>
          </button>
        ))}
      </nav>
    </main>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentPath, setCurrentPath] = useState(getInitialPath);
  const [showAndroidPrompt, setShowAndroidPrompt] = useState(() => {
    try {
      const isAndroidChrome = /Android/i.test(navigator.userAgent) && /Chrome/i.test(navigator.userAgent) && !navigator.userAgent.includes("; wv");
      return isAndroidChrome && !window.localStorage.getItem("yemzy-edge-android-prompt-seen");
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (showAndroidPrompt) {
      try { window.localStorage.setItem("yemzy-edge-android-prompt-seen", "1"); } catch {}
    }
  }, [showAndroidPrompt]);

  useEffect(() => {
    const handlePopState = () => setCurrentPath(window.location.pathname);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  function navigateToRoute(path: string) {
    const basePath = import.meta.env.BASE_URL.endsWith("/")
      ? import.meta.env.BASE_URL
      : `${import.meta.env.BASE_URL}/`;
    const targetPath = path === "/" ? basePath : `${basePath}${path.replace(/^\/+/, "")}`;
    if (window.location.pathname === targetPath) return;
    window.history.pushState({}, "", targetPath);
    setCurrentPath(targetPath);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setNotice("We couldn't restore your session. Please log in again.");
      setSession(data.session);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const isSignup = mode === "signup";
  const isRecovery = mode === "recovery";
  const redirectUrl = `${window.location.origin}${import.meta.env.BASE_URL}`;

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setNotice("");
    setPassword("");
    setConfirmPassword("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");

    if (isSignup && name.trim().length < 2) {
      setNotice("Enter your name to continue.");
      return;
    }
    if (!isRecovery && password.length < 8) {
      setNotice("Use a password with at least 8 characters.");
      return;
    }
    if (isSignup && password !== confirmPassword) {
      setNotice("Your passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      if (isRecovery) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectUrl });
        if (error) throw error;
        setNotice("If an account exists for that email, a password recovery link has been sent.");
      } else if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: redirectUrl },
        });
        if (error) throw error;
        setNotice(data.session ? "Your account is ready. Opening your EDGE workspace…" : "Your account has been created. Check your email to confirm your address, then log in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();
    if (error) setNotice(error.message);
  }

  if (authLoading) {
    return <main className="auth-loading"><EdgeBrand /><span>Preparing your secure workspace…</span></main>;
  }
  if (session) return (
    <>
      <Dashboard session={session} onLogout={handleLogout} route={routeFromPath(currentPath)} onNavigateRoute={navigateToRoute} />
      <AndroidReleaseNotice />
      {showAndroidPrompt && <aside className="android-first-visit-prompt" role="dialog" aria-label="Download YEMZY EDGE for Android">
        <button className="android-prompt-close" type="button" aria-label="Dismiss download invitation" onClick={() => setShowAndroidPrompt(false)}>×</button>
        <span className="android-prompt-kicker">YEMZY EDGE FOR ANDROID</span>
        <strong>Take your trading workspace with you.</strong>
        <span>Download the Android app and use the floating Companion while you trade.</span>
        <a href={`${import.meta.env.BASE_URL}download/`}>Download for Android <span aria-hidden="true">↗</span></a>
      </aside>}
    </>
  );

  return (
    <main className="page-shell">
      <AndroidReleaseNotice />
      <section className="brand-panel">
        <div className="brand-panel-top">
          <EdgeBrand />
          <span className="platform-label">TRADING INTELLIGENCE</span>
        </div>
        <div className="brand-message">
          <div className="eyebrow"><span className="eyebrow-line" /> CLARITY. CONTROL. CONSISTENCY.</div>
          <h1>Trade with<br /><span>intention.</span></h1>
          <p>Build your plan. Respect your rules. Understand the decisions behind every trade.</p>
        </div>
        <div className="panel-bottom">
          <div className="orbit-art" aria-hidden="true"><span className="orbit orbit-one" /><span className="orbit orbit-two" /><span className="orbit-core" /><span className="orbit-dot dot-one" /><span className="orbit-dot dot-two" /></div>
          <div className="panel-caption"><span className="caption-index">01 / YOUR EDGE</span><span>Discipline is a decision.</span></div>
          <span className="copyright">© {new Date().getFullYear()} YEMZY TECHNOLOGY</span>
        </div>
      </section>
      <section className="auth-panel">
        <header className="mobile-brand"><EdgeBrand /></header>
        {showAndroidPrompt && <aside className="android-first-visit-prompt" role="dialog" aria-label="Download YEMZY EDGE for Android">
          <button className="android-prompt-close" type="button" aria-label="Dismiss download invitation" onClick={() => setShowAndroidPrompt(false)}>×</button>
          <span className="android-prompt-kicker">YEMZY EDGE FOR ANDROID</span>
          <strong>Take your trading workspace with you.</strong>
          <span>Download the Android app and use the floating Companion while you trade.</span>
          <a href={`${import.meta.env.BASE_URL}download/`}>Download for Android <span aria-hidden="true">↗</span></a>
        </aside>}
        <div className="auth-content">
          <div className="auth-heading">
            <span className="auth-kicker">{isSignup ? "START WITH A PLAN" : isRecovery ? "ACCOUNT RECOVERY" : "WELCOME BACK"}</span>
            <h2>{isSignup ? "Create your account" : isRecovery ? "Reset your password." : "Good to have you back."}</h2>
            <p>{isSignup ? "Set up your EDGE profile and take control of your trading process." : isRecovery ? "Enter your account email and we'll send you a secure recovery link." : "Sign in to continue building a more disciplined trading process."}</p>
          </div>
          {!isRecovery && <div className="auth-switch" role="tablist" aria-label="Account access">
            <button type="button" role="tab" aria-selected={!isSignup} className={!isSignup ? "active" : ""} onClick={() => switchMode("login")}>Log in</button>
            <button type="button" role="tab" aria-selected={isSignup} className={isSignup ? "active" : ""} onClick={() => switchMode("signup")}>Get started</button>
          </div>}
          <form className="auth-form" onSubmit={handleSubmit}>
            {isSignup && <label className="field"><span>Full name</span><input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your full name" required /></label>}
            <label className="field"><span>Email address</span><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required /></label>
            {!isRecovery && <label className="field"><span>Password</span><div className="password-wrap"><input type={showPassword ? "text" : "password"} autoComplete={isSignup ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" minLength={8} required /><button className="show-password" type="button" onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? "Hide" : "Show"}</button></div></label>}
            {isSignup && <label className="field"><span>Confirm password</span><input type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter your password again" minLength={8} required /></label>}
            {notice && <div className="notice" role="status">{notice}</div>}
            <button className="submit-button" type="submit" disabled={isLoading}><span>{isLoading ? "Please wait..." : isSignup ? "Create account" : isRecovery ? "Send recovery link" : "Log in to EDGE"}</span><span className="button-arrow" aria-hidden="true">↗</span></button>
          </form>
          {!isSignup && !isRecovery && <button className="forgot-link" type="button" onClick={() => switchMode("recovery")}>Forgot password?</button>}
          {isRecovery && <button className="forgot-link" type="button" onClick={() => switchMode("login")}>Back to log in</button>}
          <div className="secure-note"><span className="secure-icon" aria-hidden="true">◇</span><span>Your trading journey. Your data. Your control.</span></div>
          <p className="demo-note">Connected to YEMZY EDGE secure authentication.</p>
        </div>
        <footer className="auth-footer"><span>Built for deliberate traders.</span><a className="android-download-link" href={`${import.meta.env.BASE_URL}download/`}>Download Android app</a><span>YEMZY EDGE <i>•</i> V 0.1</span></footer>
      </section>
    </main>
  );
}
