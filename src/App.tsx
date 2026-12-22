import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import EdgeBrand from "./components/EdgeBrand";

type AuthMode = "login" | "signup" | "recovery";
type Section = "Home" | "Markets" | "Plans" | "Journal" | "More";

const navigation: { label: Section; icon: string }[] = [
  { label: "Home", icon: "⌂" },
  { label: "Markets", icon: "⌁" },
  { label: "Plans", icon: "▤" },
  { label: "Journal", icon: "▧" },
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
          {["Backtesting", "Discipline", "Performance analytics", "Trading psychology", "Settings"].map((item) => (
            <div className="coming-list-item" key={item}><span>{item}</span><span>Coming soon</span></div>
          ))}
        </div>
      )}
      <button className="back-home" type="button" onClick={onHome}>← Back to Home</button>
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
        <div>
          <span className="performance-metric-label">Net performance</span>
          <strong>—</strong>
          <span className="performance-helper">Waiting for your first recorded trades</span>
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

function Dashboard({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [active, setActive] = useState<Section>("Home");
  const metadataName = session.user.user_metadata?.full_name;
  const firstName = typeof metadataName === "string" && metadataName.trim()
    ? metadataName.trim().split(/\s+/)[0]
    : session.user.email?.split("@")[0] || "Trader";

  function selectSection(section: Section) {
    setActive(section);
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
              {item.label !== "Home" && <small>Coming soon</small>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-status"><span className="status-dot" /> Workspace ready</div>
          <button className="sidebar-logout" type="button" onClick={onLogout}>↗ <span>Log out</span></button>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="topbar-mobile-brand"><EdgeBrand compact /></div>
          <div className="topbar-context"><span className="status-dot" /> PERSONAL TRADING WORKSPACE</div>
          <div className="profile-chip"><span className="profile-avatar">{firstName.slice(0, 1).toUpperCase()}</span><span>{firstName}</span></div>
        </header>

        {active === "Home" ? (
          <div className="dashboard-content">
            <div className="home-heading">
              <div>
                <span className="section-kicker">YOUR EDGE STARTS HERE</span>
                <h1>Welcome back, {firstName}.</h1>
                <p>A clear space to plan, learn and trade with intention.</p>
              </div>
              <div className="date-chip"><span className="date-dot" /> Your workspace</div>
            </div>

            <section className="welcome-card">
              <div className="welcome-copy">
                <span className="welcome-label">CLARITY. CONTROL. CONSISTENCY.</span>
                <h2>Trade with<br /><em>intention.</em></h2>
                <p>Your process matters more than any single trade. Start with a plan and build from there.</p>
              </div>
              <div className="welcome-art" aria-hidden="true">
                <div className="art-ring ring-a" /><div className="art-ring ring-b" />
                <div className="art-core"><span>Y</span></div>
                <i className="art-point point-a" /><i className="art-point point-b" /><i className="art-point point-c" />
              </div>
              <div className="welcome-foot"><span>YEMZY EDGE</span><span>TRADE SMARTER. GROW BETTER.</span></div>
            </section>

            <PerformanceChart />

            <div className="home-section-title">
              <div><span className="section-kicker">YOUR WORKSPACE</span><h2>Pick up where you left off</h2></div>
            </div>
            <div className="workspace-grid">
              <button className="workspace-card plan-card" type="button" onClick={() => selectSection("Plans")}>
                <span className="workspace-icon">▤</span><span className="card-arrow">↗</span>
                <strong>Trading plans</strong><span className="workspace-description">Create a clear plan before your next trade.</span>
                <span className="workspace-state">Coming soon</span>
              </button>
              <button className="workspace-card market-card" type="button" onClick={() => selectSection("Markets")}>
                <span className="workspace-icon">⌁</span><span className="card-arrow">↗</span>
                <strong>Explore markets</strong><span className="workspace-description">Your market charts and analysis will live here.</span>
                <span className="workspace-state">Coming soon</span>
              </button>
              <button className="workspace-card journal-card" type="button" onClick={() => selectSection("Journal")}>
                <span className="workspace-icon">▧</span><span className="card-arrow">↗</span>
                <strong>Trading journal</strong><span className="workspace-description">Record your decisions and learn from them.</span>
                <span className="workspace-state">Coming soon</span>
              </button>
            </div>

            <section className="activity-panel">
              <div className="activity-heading"><div><span className="section-kicker">YOUR PROGRESS</span><h2>Recent activity</h2></div><span className="quiet-pill">No activity yet</span></div>
              <div className="empty-activity"><span className="empty-symbol">⌁</span><div><strong>Your trading story starts here.</strong><p>When you begin using EDGE tools, your recent activity will appear here. No sample trades or made-up performance figures.</p></div></div>
            </section>
            <footer className="dashboard-footer"><span>© {new Date().getFullYear()} YEMZY TECHNOLOGY</span><span>Built for deliberate traders.</span></footer>
          </div>
        ) : (
          <div className="dashboard-content"><ComingSoon section={active} onHome={() => setActive("Home")} /></div>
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
  if (session) return <Dashboard session={session} onLogout={handleLogout} />;

  return (
    <main className="page-shell">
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
        <footer className="auth-footer"><span>Built for deliberate traders.</span><span>YEMZY EDGE <i>•</i> V 0.1</span></footer>
      </section>
    </main>
  );
}
