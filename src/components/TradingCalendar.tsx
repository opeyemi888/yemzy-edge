import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

type Trade = {
  id: string; instrument: string | null; market: string | null; direction: string | null;
  status: string; opened_at: string | null; closed_at: string | null;
  net_result: number | string | null; result_currency: string | null;
  account_currency: string | null; account_name: string | null;
};
type Event = { trade: Trade; opened: boolean; closed: boolean };
type Total = { currency: string; amount: number };

const keyOf = (date: Date) => String(date.getFullYear()) + "-" +
  String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
const keyOfValue = (value: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : keyOf(date);
};
const currencyOf = (trade: Trade) => (trade.result_currency || trade.account_currency || "USD").toUpperCase();
const formatMoney = (amount: number, currency: string) => {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount); }
  catch { return currency + " " + amount.toFixed(2); }
};
function totalsOf(trades: Trade[]): Total[] {
  const totals = new Map<string, number>();
  trades.forEach((trade) => {
    if (trade.net_result === null || trade.net_result === undefined || trade.net_result === "") return;
    const amount = Number(trade.net_result);
    if (Number.isFinite(amount)) {
      const currency = currencyOf(trade);
      totals.set(currency, (totals.get(currency) || 0) + amount);
    }
  });
  return Array.from(totals, ([currency, amount]) => ({ currency, amount })).sort((a, b) => a.currency.localeCompare(b.currency));
}
function Totals({ items, compact = false }: { items: Total[]; compact?: boolean }) {
  if (!items.length) return <span className="edge-calendar-no-result">No recorded P/L</span>;
  return <span className={compact ? "edge-calendar-totals is-compact" : "edge-calendar-totals"}>
    {items.map(item => <span key={item.currency} className={item.amount > 0 ? "is-profit" : item.amount < 0 ? "is-loss" : "is-flat"}>
      {item.amount > 0 ? "+" : ""}{formatMoney(item.amount, item.currency)}
    </span>)}
  </span>;
}

export default function TradingCalendar({ onAdd, onEdit }: { onAdd: () => void; onEdit: (id: string) => void }) {
  const [month, setMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  const [selectedDay, setSelectedDay] = useState(() => keyOf(new Date()));
  const [trades, setTrades] = useState<Trade[]>([]);
  const [openCount, setOpenCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const monthLabel = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      const auth = await supabase.auth.getUser();
      if (!active) return;
      if (auth.error || !auth.data.user) {
        setError("Please sign in again to view your trading calendar.");
        setTrades([]); setOpenCount(null); setLoading(false); return;
      }
      const start = new Date(year, monthIndex, 1).toISOString();
      const end = new Date(year, monthIndex + 1, 1).toISOString();
      const dateFilter = "and(opened_at.gte." + start + ",opened_at.lt." + end + "),and(closed_at.gte." + start + ",closed_at.lt." + end + ")";
      const [monthResult, openResult] = await Promise.all([
        supabase.from("trading_journal_trades")
          .select("id,instrument,market,direction,status,opened_at,closed_at,net_result,result_currency,account_currency,account_name")
          .eq("user_id", auth.data.user.id).neq("status", "Draft").or(dateFilter).order("opened_at", { ascending: true }),
        supabase.from("trading_journal_trades").select("id", { count: "exact", head: true })
          .eq("user_id", auth.data.user.id).eq("status", "Open"),
      ]);
      if (!active) return;
      if (monthResult.error) { setError("Your trading records could not be loaded. Please try again."); setTrades([]); }
      else setTrades((monthResult.data || []) as Trade[]);
      setOpenCount(openResult.error ? null : (openResult.count ?? 0));
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [year, monthIndex, reload]);

  const events = useMemo(() => {
    const grouped: Record<string, Event[]> = {};
    trades.forEach(trade => {
      const openedKey = keyOfValue(trade.opened_at);
      const closedKey = trade.status === "Closed" ? keyOfValue(trade.closed_at) : null;
      new Set([openedKey, closedKey].filter((value): value is string => Boolean(value))).forEach(day => {
        (grouped[day] ||= []).push({ trade, opened: openedKey === day, closed: closedKey === day });
      });
    });
    return grouped;
  }, [trades]);

  const closedMonth = trades.filter(trade => trade.status === "Closed" &&
    (keyOfValue(trade.closed_at) || "").startsWith(String(year) + "-" + String(monthIndex + 1).padStart(2, "0") + "-"));
  const wins = closedMonth.filter(t => t.net_result !== null && t.net_result !== undefined && Number(t.net_result) > 0).length;
  const losses = closedMonth.filter(t => t.net_result !== null && t.net_result !== undefined && Number(t.net_result) < 0).length;
  const monthlyTotals = useMemo(() => totalsOf(closedMonth), [trades, year, monthIndex]);
  const leading = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const count = new Date(year, monthIndex + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((leading + count) / 7) * 7 }, (_, i) => {
    const day = i - leading + 1;
    return day < 1 || day > count ? null : new Date(year, monthIndex, day);
  });
  const selectedEvents = events[selectedDay] || [];
  const selectedDate = new Date(selectedDay + "T12:00:00");
  const selectedLabel = selectedDate.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  function moveMonth(offset: number) {
    const next = new Date(year, monthIndex + offset, 1);
    setMonth(next); setSelectedDay(keyOf(next));
  }
  function toneOf(items: Event[]) {
    const closed = items.filter(e => e.closed && e.trade.net_result !== null && e.trade.net_result !== undefined);
    const positive = closed.some(e => Number(e.trade.net_result) > 0);
    const negative = closed.some(e => Number(e.trade.net_result) < 0);
    if (positive && negative) return "is-mixed";
    if (positive) return "is-win";
    if (negative) return "is-loss";
    if (items.some(e => e.closed)) return "is-flat";
    return items.length ? "is-open" : "";
  }

  return <div className="edge-calendar">
    <div className="edge-calendar-heading">
      <div><span className="section-kicker">YOUR TRADING ACTIVITY</span><h2>Trading Calendar</h2>
        <p>Every date and result comes from your saved journal entries.</p></div>
      <button type="button" className="journal-primary-button" onClick={onAdd}>+ Add trade</button>
    </div>

    <div className="edge-calendar-stats">
      <div className="edge-calendar-stat"><span>Closed trades</span><strong>{loading ? "—" : closedMonth.length}</strong><small>This month</small></div>
      <div className="edge-calendar-stat is-positive"><span>Winning trades</span><strong>{loading ? "—" : wins}</strong><small>Recorded positive results</small></div>
      <div className="edge-calendar-stat is-negative"><span>Losing trades</span><strong>{loading ? "—" : losses}</strong><small>Recorded negative results</small></div>
      <div className="edge-calendar-stat"><span>Open positions</span><strong>{loading || openCount === null ? "—" : openCount}</strong><small>Currently open</small></div>
    </div>

    <section className="edge-calendar-panel edge-calendar-main-panel">
      <div className="edge-calendar-month-head"><div><span className="section-kicker">MONTHLY PERFORMANCE</span><h3>{monthLabel}</h3></div>
        <div className="edge-calendar-month-actions">
          <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)}>‹</button>
          <button type="button" className="edge-calendar-today" onClick={() => { const now = new Date(); setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setSelectedDay(keyOf(now)); }}>Today</button>
          <button type="button" aria-label="Next month" onClick={() => moveMonth(1)}>›</button>
        </div>
      </div>
      <div className="edge-calendar-month-total"><span>Net realised result</span><Totals items={monthlyTotals} />
        {closedMonth.some(t => t.net_result === null || t.net_result === undefined) && <small>Some closed trades do not have a recorded net result yet.</small>}
      </div>
      <div className="edge-calendar-legend"><span><i className="is-win" /> Winning day</span><span><i className="is-loss" /> Losing day</span><span><i className="is-mixed" /> Mixed results</span><span><i className="is-open" /> Open trade</span></div>

      {loading ? <div className="edge-calendar-state">Loading your real trading dates and results…</div> :
      error ? <div className="edge-calendar-state is-error" role="alert"><strong>{error}</strong><button type="button" onClick={() => setReload(v => v + 1)}>Try again</button></div> :
      <div className="edge-calendar-grid" aria-label={monthLabel + " trading calendar"}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => <div className="edge-calendar-weekday" key={day}>{day}</div>)}
        {cells.map((date, i) => {
          if (!date) return <div className="edge-calendar-empty" key={"blank-" + i} />;
          const day = keyOf(date); const items = events[day] || [];
          const closed = items.filter(e => e.closed);
          const opened = items.filter(e => e.opened).length;
          const dayTotals = totalsOf(closed.map(e => e.trade).filter(t => t.net_result !== null && t.net_result !== undefined));
          const classes = "edge-calendar-day " + toneOf(items) + (selectedDay === day ? " is-selected" : "") + (day === keyOf(new Date()) ? " is-today" : "");
          return <button type="button" key={day} className={classes} onClick={() => setSelectedDay(day)} aria-pressed={selectedDay === day}
            aria-label={date.toLocaleDateString() + ", " + items.length + " journal events"}>
            <span className="edge-calendar-day-number">{date.getDate()}</span>
            {closed.length > 0 && <span className="edge-calendar-count">{closed.length} closed</span>}
            {opened > 0 && <span className="edge-calendar-opened">{opened} opened</span>}
            {dayTotals.length > 0 && <Totals items={dayTotals} compact />}
            {items.length === 0 && <span className="edge-calendar-dash">—</span>}
          </button>;
        })}
      </div>}
    </section>

    <section className="edge-calendar-panel edge-calendar-selected">
      <div className="edge-calendar-selected-head"><div><span className="section-kicker">SELECTED DATE</span><h3>{selectedLabel}</h3></div>
        <span>{selectedEvents.length} {selectedEvents.length === 1 ? "journal event" : "journal events"}</span></div>
      {loading ? <div className="edge-calendar-state">Loading date details…</div> :
      selectedEvents.length === 0 ? <div className="edge-calendar-no-day"><span>▦</span><strong>No journal activity on this date.</strong>
        <p>Saved trades with this entry or closing date will appear here.</p></div> :
      <div className="edge-calendar-trades">{selectedEvents.map(({ trade, opened, closed }) => {
        const result = trade.net_result === null || trade.net_result === undefined || trade.net_result === "" ? null : Number(trade.net_result);
        const status = closed ? "Closed on this date" : trade.status === "Open" ? "Open position" :
          trade.closed_at ? "Opened here · closed " + new Date(trade.closed_at).toLocaleDateString() : "Opened on this date";
        return <button type="button" className="edge-calendar-trade" key={trade.id} onClick={() => onEdit(trade.id)}>
          <span className="edge-calendar-trade-main"><strong>{trade.instrument || "Unnamed instrument"}</strong>
            <small>{[trade.direction, trade.market, trade.account_name].filter(Boolean).join(" · ") || "Trade details"}</small></span>
          <span className="edge-calendar-trade-status">{status}</span>
          <strong className={"edge-calendar-trade-result " + (closed && result !== null && result > 0 ? "is-profit" : closed && result !== null && result < 0 ? "is-loss" : "")}>
            {closed ? (result === null || !Number.isFinite(result) ? "Result not recorded" : formatMoney(result, currencyOf(trade))) : opened ? "Entry recorded" : "View trade"}
          </strong><span className="edge-calendar-arrow">›</span>
        </button>;
      })}</div>}
    </section>
    <p className="edge-calendar-footnote">Results use each trade's recorded closing date and net result. Open trades are not counted as wins or losses. Different currencies are shown separately.</p>
  </div>;
}
