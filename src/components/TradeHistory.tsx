import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type TradeRow = {
  id: string;
  instrument: string | null;
  market: string | null;
  direction: string | null;
  status: string;
  opened_at: string | null;
  net_result: number | string | null;
  result_currency: string | null;
  account_currency: string;
  account_name: string | null;
};

const PAGE_SIZE = 25;
type StatusFilter = "All" | "Draft" | "Open" | "Closed";

export default function TradeHistory({ onAdd, onEdit }: { onAdd: () => void; onEdit: (id: string) => void }) {
  const [trades, setTrades] = useState<TradeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (page === 0) setLoading(true);
      else setLoadingMore(true);
      setError("");

      let request = supabase
        .from("trading_journal_trades")
        .select("id,instrument,market,direction,status,opened_at,net_result,result_currency,account_currency,account_name,updated_at")
        .order("updated_at", { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (statusFilter !== "All") request = request.eq("status", statusFilter);
      const term = search.trim().replace(/[,%()]/g, " ").replace(/\s+/g, " ");
      if (term) request = request.or(`instrument.ilike.%${term}%,market.ilike.%${term}%,account_name.ilike.%${term}%`);

      const { data, error: queryError } = await request;
      if (!active) return;
      if (queryError) {
        setError("Your trade history could not be loaded. Please try again.");
        if (page === 0) setTrades([]);
      } else {
        const rows = (data || []) as TradeRow[];
        setTrades(current => page === 0 ? rows : [...current, ...rows]);
        setHasMore(rows.length === PAGE_SIZE);
      }
      setLoading(false);
      setLoadingMore(false);
    }
    void load();
    return () => { active = false; };
  }, [page, search, statusFilter]);

  const changeSearch = (value: string) => { setSearch(value); setPage(0); };
  const changeFilter = (value: StatusFilter) => { setStatusFilter(value); setPage(0); };

  const money = (amount: number | string | null, currency: string | null) => {
    if (amount === null || amount === undefined) return "—";
    const number = Number(amount);
    if (!Number.isFinite(number)) return "—";
    try {
      return new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "USD", maximumFractionDigits: 2 }).format(number);
    } catch {
      return (currency || "") + " " + number.toFixed(2);
    }
  };

  return (
    <div className="trade-history-preview">
      <div className="trade-history-intro">
        <span className="section-kicker">YOUR RECORDED TRADES</span>
        <h2>Your trade history.</h2>
        <p>Find a trade, open it and continue editing whenever you need.</p>
      </div>

      <div className="trade-history-tools">
        <label className="trade-history-search">
          <span aria-hidden="true">⌕</span>
          <input value={search} onChange={event => changeSearch(event.target.value)} placeholder="Search instrument, market or account" aria-label="Search trade history" />
          {search && <button type="button" onClick={() => changeSearch("")} aria-label="Clear search">×</button>}
        </label>
        <div className="trade-history-filters" role="group" aria-label="Filter trade history">
          {(["All", "Draft", "Open", "Closed"] as StatusFilter[]).map(filter =>
            <button type="button" key={filter} className={statusFilter === filter ? "active" : ""} aria-pressed={statusFilter === filter} onClick={() => changeFilter(filter)}>{filter}</button>
          )}
        </div>
      </div>

      {loading ? <div className="trade-history-empty"><strong>Loading your trade records…</strong></div> :
        error ? <div className="trade-history-empty" role="alert"><strong>{error}</strong></div> :
        trades.length === 0 ? <div className="trade-history-empty"><span>▤</span><strong>{search || statusFilter !== "All" ? "No matching trades" : "No trade journals yet"}</strong><p>{search || statusFilter !== "All" ? "Try another search or status filter." : "Your saved trades and drafts will appear here. No sample trades or made-up results."}</p>{!search && statusFilter === "All" && <button type="button" className="journal-primary-button" onClick={onAdd}>Add your first trade</button>}</div> :
        <>
          <div className="trade-history-list">
            {trades.map(trade => {
              const result = trade.status === "Draft" ? "Draft" : trade.status === "Open" ? "Open position" : money(trade.net_result, trade.result_currency || trade.account_currency);
              const isProfit = trade.status === "Closed" && Number(trade.net_result) > 0;
              const isLoss = trade.status === "Closed" && Number(trade.net_result) < 0;
              return <button type="button" className="trade-history-row" key={trade.id} onClick={() => onEdit(trade.id)}>
                <span className="trade-history-main">
                  <strong>{trade.instrument || "Untitled draft"}</strong>
                  <small>{[trade.direction, trade.market, trade.account_name].filter(Boolean).join(" · ") || "Details not completed"}</small>
                </span>
                <span className="trade-history-date">{trade.opened_at ? new Date(trade.opened_at).toLocaleDateString() : "No date"}</span>
                <span className={`trade-history-status ${trade.status === "Open" ? "is-open" : trade.status === "Draft" ? "is-draft" : "is-closed"}`}>{trade.status}</span>
                <strong className={`trade-history-result ${isProfit ? "is-profit" : isLoss ? "is-loss" : ""}`}>{result}</strong>
                <span className="trade-history-chevron" aria-hidden="true">›</span>
              </button>;
            })}
          </div>
          <div className="trade-history-footer">
            <span>Showing {trades.length}{hasMore ? "+" : ""} {trades.length === 1 ? "trade" : "trades"}</span>
            {hasMore && <button type="button" className="trade-history-load-more" disabled={loadingMore} onClick={() => setPage(current => current + 1)}>{loadingMore ? "Loading…" : "Load more trades"}</button>}
          </div>
        </>}
    </div>
  );
}
