import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type TradeRow = {
  id: string;
  instrument: string;
  market: string;
  direction: string;
  status: string;
  opened_at: string | null;
  net_result: number | string | null;
  result_currency: string | null;
  account_currency: string;
  account_name: string | null;
};

export default function TradeHistory({ onAdd, onEdit }: { onAdd: () => void; onEdit: (id: string) => void }) {
  const [trades, setTrades] = useState<TradeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      const { data, error: queryError } = await supabase
        .from("trading_journal_trades")
        .select("id,instrument,market,direction,status,opened_at,net_result,result_currency,account_currency,account_name,updated_at")
        .order("updated_at", { ascending: false });
      if (!active) return;
      if (queryError) setError("Your trade history could not be loaded. Please refresh and try again.");
      else setTrades((data || []) as TradeRow[]);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  const money = (amount: number | string | null, currency: string | null) => {
    if (amount === null || amount === undefined) return "Result not recorded";
    const number = Number(amount);
    if (!Number.isFinite(number)) return "Result not recorded";
    try {
      return new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "USD", maximumFractionDigits: 2 }).format(number);
    } catch {
      return (currency || "") + " " + number.toFixed(2);
    }
  };

  return (
    <div className="trade-history-preview">
      <div className="trade-history-intro"><span className="section-kicker">YOUR RECORDED TRADES</span><h2>Your trade history.</h2><p>Only trades saved to your private journal appear here. Open trades are kept separate from completed results.</p></div>
      {loading ? <div className="trade-history-empty"><strong>Loading your trade records…</strong></div> :
        error ? <div className="trade-history-empty" role="alert"><strong>{error}</strong></div> :
        trades.length === 0 ? <div className="trade-history-empty"><span>▤</span><strong>No trade journals yet</strong><p>Your saved trades and drafts will appear here. No sample trades or made-up results.</p><button type="button" className="journal-primary-button" onClick={onAdd}>Add your first trade</button></div> :
        <div className="trade-history-list">
          {trades.map(trade => <article className="trade-history-row" key={trade.id}>
            <div className="trade-history-symbol"><strong>{trade.instrument || "Untitled draft"}</strong><small>{[trade.market, trade.account_name].filter(Boolean).join(" · ") || "Details not completed"}</small></div>
            <div className="trade-history-direction"><strong>{trade.direction || "Direction not set"}</strong><small>{trade.opened_at ? new Date(trade.opened_at).toLocaleString() : "Entry date not set"}</small></div>
            <span className={trade.status === "Open" ? "trade-history-status is-open" : trade.status === "Draft" ? "trade-history-status is-draft" : "trade-history-status is-closed"}>{trade.status}</span>
            <strong className="trade-history-result">{trade.status === "Draft" ? "Not yet completed" : trade.status === "Open" ? "Open position" : money(trade.net_result, trade.result_currency || trade.account_currency)}</strong><button type="button" className="trade-secondary-button" onClick={() => onEdit(trade.id)}>{trade.status === "Draft" ? "Continue editing" : "View / edit"}</button>
          </article>)}
        </div>}
    </div>
  );
}
