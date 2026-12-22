import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "../lib/supabase";

type Answers = Record<string, string>;
type Screenshot = { file: File; preview: string };
type SavedScreenshot = { id: string; role: string; filename: string; url: string };
type EntryRow = { price: string; quantity: string; enteredAt: string; fee: string };
type ExitRow = { price: string; quantity: string; exitedAt: string; gross: string; fees: string; net: string };

const explainers: Record<string, string> = {
  account: "Name the broker or exchange account this trade belongs to. Use the same name consistently.",
  market: "Choose the market the instrument belongs to. EDGE supports different markets and trading styles.",
  instrument: "Enter the exact symbol or asset, for example EURUSD, BTCUSDT, AAPL or NAS100.",
  timeframe: "Record the chart timeframe you used to make the decision.",
  bias: "Your directional expectation before entry, not what the chart showed afterwards.",
  structure: "Describe the market condition you observed. Different methods can describe structure differently.",
  confirmation: "What evidence gave you permission to enter?",
  entryReason: "A short note is enough. You can leave this blank.",
  invalidation: "What would prove your trade idea wrong?",
  risk: "Planned risk is what you intended to lose if the idea failed. Actual risk may be different.",
  stop: "The stop or invalidation price at entry. Leave blank if you had no stop.",
  target: "Your initial planned target at the time of entry.",
  execution: "Assess how closely you followed your intended entry process, independently of the result.",
  management: "Describe how you managed the trade: held, moved stop, scaled in, took partials, trailed, or exited early.",
  psychology: "Record your emotional state honestly. This helps identify repeated patterns.",
  mistake: "A mistake is a process or decision error, not simply a losing result.",
  lesson: "Focus on one practical lesson you can apply next time."
};

const choiceSets: Record<string, string[]> = {
  market: ["Forex", "Cryptocurrency", "Stocks", "Indices", "Commodities", "Options", "Futures", "Other"],
  direction: ["Long / Buy", "Short / Sell"],
  status: ["Open", "Closed"],
  timeframe: ["1m", "3m", "5m", "15m", "30m", "1H", "2H", "4H", "6H", "8H", "1D", "1W", "1M", "Multiple", "Other"],
  session: ["Sydney", "Tokyo", "London", "New York", "Overlap", "Outside main sessions", "Not applicable"],
  bias: ["Bullish", "Bearish", "Neutral / Range", "No clear bias", "Other"],
  structure: ["Uptrend", "Downtrend", "Range", "Breakout", "Reversal", "Compression", "Other", "Not sure"],
  liquidity: ["Buy-side liquidity", "Sell-side liquidity", "Equal highs / lows", "Previous day / week levels", "Not part of my method", "Other"],
  confirmation: ["Price action", "Market structure shift / break", "Indicator signal", "Volume / order flow", "Fundamental catalyst", "Multiple confirmations", "Other", "No clear confirmation"],
  orderType: ["Market", "Limit", "Stop", "Other"],
  entryMethod: ["Single entry", "Scaled in / multiple entries", "Breakout entry", "Pullback entry", "Limit order", "Market order", "Other"],
  condition: ["Trending", "Ranging", "Volatile", "Consolidating", "News-driven", "Mixed / unclear", "Other"],
  execution: ["Followed plan exactly", "Minor deviation", "Major deviation", "Entered impulsively", "Not sure"],
  management: ["Held to target", "Moved stop loss", "Trailed stop loss", "Took partial profits", "Scaled into position", "Exited early", "Held beyond plan", "Other"],
  emotion: ["Calm", "Confident", "Patient", "Fearful", "Greedy", "Anxious", "Frustrated", "FOMO", "Revenge trading", "Overconfident", "Other"],
  yesNo: ["Yes", "No", "Not sure"],
  mistakeType: ["Entered too early", "Entered too late", "Chased price / FOMO", "Moved stop loss", "Removed stop loss", "Risked too much", "Exited too early", "Held too long", "Ignored my plan", "Revenge traded", "Overtraded", "Poor analysis", "Execution / platform error", "Other"]
};

const numeric = (value: string) => {
  if (!value.trim()) return null;
  const cleaned = value.replace(/[₦$€£¥₹,\s]/g, "");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
};
const dateValue = (value: string) => value ? new Date(value).toISOString() : null;

function AddTradeJournal({ onBack, tradeId }: { onBack: () => void; tradeId?: string | null }) {
  const [answers, setAnswers] = useState<Answers>({ status: "Open", accountCurrency: "USD" });
  const [activeSection, setActiveSection] = useState("basics");
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [screenshots, setScreenshots] = useState<Record<string, Screenshot>>({});
  const [savedScreenshots, setSavedScreenshots] = useState<SavedScreenshot[]>([]);
  const [baselineSnapshot, setBaselineSnapshot] = useState<string | null>(null);
  const [mistakeTypes, setMistakeTypes] = useState<string[]>([]);
  const [extraEntries, setExtraEntries] = useState<EntryRow[]>([]);
  const [partialExits, setPartialExits] = useState<ExitRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [showSaveChoice, setShowSaveChoice] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const [recordId, setRecordId] = useState<string | null>(tradeId || null);
  const [editingLoaded, setEditingLoaded] = useState(!tradeId);

  useEffect(() => {
    if (!tradeId) return;
    let active = true;
    (async () => {
      const { data, error } = await supabase.from("trading_journal_trades").select("*").eq("id", tradeId).single();
      if (!active) return;
      if (error || !data) { setSaveError("This journal entry could not be opened. Please return to Trade History and try again."); setEditingLoaded(true); return; }
      const map: Record<string, string> = {
        account: "account_name", accountCurrency: "account_currency", market: "market", instrument: "instrument",
        direction: "direction", status: "status", openedAt: "opened_at", closedAt: "closed_at",
        timeframe: "analysis_timeframe", session: "trading_session", bias: "directional_bias",
        structure: "market_structure", liquidity: "liquidity_area", confirmation: "entry_confirmation",
        entryReason: "entry_reason", invalidation: "invalidation", contextNotes: "market_context",
        marketCondition: "market_condition", entryMethod: "entry_method", orderType: "entry_order_type",
        confidence: "confidence_before", entryPrice: "average_entry_price", stopPrice: "stop_price",
        targetPrice: "initial_target_price", positionSize: "position_size", positionUnit: "position_unit",
        accountBalance: "account_balance_before", plannedRisk: "planned_risk_amount",
        plannedRiskPercent: "planned_risk_percent", actualRisk: "actual_risk_amount",
        actualRiskPercent: "actual_risk_percent", plannedRR: "planned_risk_reward",
        riskRewardOverride: "risk_reward_override", grossResult: "gross_result", netResult: "net_result",
        resultCurrency: "result_currency", fees: "fees_total", exitPrice: "average_exit_price",
        exitReason: "exit_reason", execution: "execution_quality", emotionBefore: "emotion_before",
        emotionDuring: "emotion_during", emotionAfter: "emotion_after", followedPlan: "followed_plan",
        outcomeNotes: "outcome_notes", whatWentWell: "what_went_well", lesson: "lesson", nextTime: "next_time"
      };
      const restored: Answers = {};
      Object.entries(map).forEach(([key, column]) => {
        const raw = (data as Record<string, unknown>)[column];
        if (raw !== null && raw !== undefined) restored[key] = key === "openedAt" || key === "closedAt"
          ? new Date(String(raw)).toISOString().slice(0, 16) : String(raw);
      });
      restored.managementBehaviour = String(data.management_behaviour || "");
      restored.managementNotes = "";
      restored.disciplineNotes = String(data.discipline_notes || "");
      restored.mistakeDetails = "";
      restored.madeMistake = data.made_mistake === true ? "Yes" : data.made_mistake === false ? "No" : "";
      const [entryResult, exitResult, mistakeResult, screenshotResult] = await Promise.all([
        supabase.from("trading_journal_entries").select("price,quantity,entered_at,entry_fee").eq("trade_id", tradeId).order("entered_at", { ascending: true }),
        supabase.from("trading_journal_exits").select("price,quantity,exited_at,gross_result,fees,net_result").eq("trade_id", tradeId).order("exited_at", { ascending: true }),
        supabase.from("trading_journal_mistakes").select("mistake_type").eq("trade_id", tradeId),
        supabase.from("trading_journal_screenshots").select("id,timeframe_role,storage_path,original_filename").eq("trade_id", tradeId)
      ]);
      if (!active) return;
      const loadError = entryResult.error || exitResult.error || mistakeResult.error || screenshotResult.error;
      if (loadError) { setSaveError("Some saved trade details could not be loaded. Please try again before editing."); setEditingLoaded(true); return; }
      const savedEntries = entryResult.data || [];
      const savedExits = exitResult.data || [];
      const loadedExtraEntries = savedEntries.slice(1).map(row => ({
        price: String(row.price), quantity: String(row.quantity),
        enteredAt: row.entered_at ? new Date(row.entered_at).toISOString().slice(0, 16) : "",
        fee: String(row.entry_fee ?? 0)
      }));
      const loadedPartialExits = savedExits.map(row => ({
        price: String(row.price), quantity: String(row.quantity),
        exitedAt: row.exited_at ? new Date(row.exited_at).toISOString().slice(0, 16) : "",
        gross: row.gross_result == null ? "" : String(row.gross_result),
        fees: String(row.fees ?? 0), net: row.net_result == null ? "" : String(row.net_result)
      }));
      const loadedMistakes = (mistakeResult.data || []).map(row => row.mistake_type);
      const screenshotRows = screenshotResult.data || [];
      const signedScreenshots = await Promise.all(screenshotRows.map(async row => {
        const { data: signed, error: signedError } = await supabase.storage.from("edge-trade-journal").createSignedUrl(row.storage_path, 60 * 60);
        if (signedError || !signed?.signedUrl) return null;
        return { id: row.id, role: row.timeframe_role, filename: row.original_filename, url: signed.signedUrl };
      }));
      if (!active) return;
      if (signedScreenshots.some(item => item === null)) setSaveError("Some saved screenshots could not be opened securely. Please try again.");
      setSavedScreenshots(signedScreenshots.filter((item): item is SavedScreenshot => item !== null));
      const loadedAnswers = { status: "Open", accountCurrency: "USD", ...restored };
      setExtraEntries(loadedExtraEntries);
      setPartialExits(loadedPartialExits);
      setMistakeTypes(loadedMistakes);
      setAnswers(loadedAnswers);
      setBaselineSnapshot(JSON.stringify({ answers: loadedAnswers, mistakeTypes: loadedMistakes, extraEntries: loadedExtraEntries, partialExits: loadedPartialExits, screenshotFiles: [] }));
      setRecordId(tradeId);
      setEditingLoaded(true);
    })();
    return () => { active = false; };
  }, [tradeId]);

  const set = (key: string, value: string) => { setSaveNotice(""); setSaveError(""); setAnswers(current => ({ ...current, [key]: value })); };
  const value = (key: string) => answers[key] || "";
  const isClosed = value("status") === "Closed";
  const currentSnapshot = useMemo(() => JSON.stringify({
    answers,
    mistakeTypes,
    extraEntries,
    partialExits,
    screenshotFiles: Object.entries(screenshots).map(([key, item]) => [key, item.file.name, item.file.size, item.file.lastModified])
  }), [answers, mistakeTypes, extraEntries, partialExits, screenshots]);
  const hasUnsavedChanges = !recordId || (baselineSnapshot !== null && currentSnapshot !== baselineSnapshot);

  const calculations = useMemo(() => {
    const balance = numeric(value("accountBalance"));
    const plannedRisk = numeric(value("plannedRisk"));
    const actualRisk = numeric(value("actualRisk"));
    const entry = numeric(value("entryPrice"));
    const stop = numeric(value("stopPrice"));
    const target = numeric(value("targetPrice"));
    const long = value("direction") === "Long / Buy";
    const riskDistance = entry !== null && stop !== null ? (long ? entry - stop : stop - entry) : null;
    const rewardDistance = entry !== null && target !== null ? (long ? target - entry : entry - target) : null;
    const rr = riskDistance !== null && rewardDistance !== null && riskDistance > 0 && rewardDistance > 0 ? rewardDistance / riskDistance : null;
    return {
      plannedPercent: balance && plannedRisk !== null && balance > 0 ? plannedRisk / balance * 100 : null,
      actualPercent: balance && actualRisk !== null && balance > 0 ? actualRisk / balance * 100 : null,
      rr
    };
  }, [answers]);

  const field = (key: string, label: string, explanation?: string, placeholder = "", type = "text", required = false): ReactNode => (
    <label className="trade-field" key={key}>
      <span>{label}{required && <em>Required</em>}</span>
      {explanation && <small>{explanation}</small>}
      <input type={type} step={type === "number" ? "any" : undefined} required={required} value={value(key)} onChange={event => set(key, event.target.value)} placeholder={placeholder} />
    </label>
  );

  const select = (key: string, label: string, options: string[], explanation?: string, required = false): ReactNode => (
    <div className="trade-field trade-custom-select" key={key}>
      <span>{label}{required && <em>Required</em>}</span>
      {explanation && <small>{explanation}</small>}
      <button type="button" className={openDropdown === key ? "trade-select-trigger is-open" : "trade-select-trigger"} aria-expanded={openDropdown === key} onClick={() => setOpenDropdown(current => current === key ? null : key)}>
        <span className={value(key) ? "has-value" : ""}>{value(key) || "Choose an answer"}</span><i>⌄</i>
      </button>
      {openDropdown === key && <div className="trade-select-options" role="listbox">
        {options.map(option => <button type="button" role="option" aria-selected={value(key) === option} key={option} onClick={() => { set(key, option); setOpenDropdown(null); }}>{option}{value(key) === option && <b>✓</b>}</button>)}
      </div>}
    </div>
  );

  const area = (key: string, label: string, explanation?: string, placeholder = ""): ReactNode => (
    <label className="trade-field trade-field-wide" key={key}>
      <span>{label} <em>Optional</em></span>
      {explanation && <small>{explanation}</small>}
      <textarea rows={3} value={value(key)} onChange={event => set(key, event.target.value)} placeholder={placeholder} />
    </label>
  );

  const screenshot = (key: string, label: string, explanation: string): ReactNode => (
    <div className="trade-field trade-field-wide trade-upload-field" key={key}>
      <label htmlFor={"trade-screenshot-" + key}>{label} <em>Optional</em></label><small>{explanation} Maximum file size: 10 MB.</small>
      <input id={"trade-screenshot-" + key} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) { setSaveError("Each screenshot must be 10 MB or smaller."); event.target.value = ""; return; }
        const reader = new FileReader();
        reader.onload = () => { if (typeof reader.result === "string") setScreenshots(current => ({ ...current, [key]: { file, preview: reader.result as string } })); };
        reader.readAsDataURL(file);
      }} />
      {savedScreenshots.filter(item => item.role === key).map(item => <div className="trade-screenshot-preview is-saved" key={item.id}>
        <a className="trade-screenshot-image-link" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={"Open saved " + label}>
          <img src={item.url} alt={label + " saved screenshot"} />
        </a>
        <div><strong>Saved screenshot</strong><small>{item.filename}</small><small>Tap the image to view full size.</small></div>
      </div>)}
      {screenshots[key] && <div className="trade-screenshot-preview">
        <img src={screenshots[key].preview} alt={label + " preview"} />
        <div><strong>Screenshot selected</strong><small>{screenshots[key].file.name}</small></div>
        <button type="button" onClick={() => setScreenshots(current => { const next = { ...current }; delete next[key]; return next; })}>Remove</button>
      </div>}
    </div>
  );

  const section = (id: string, number: string, title: string, description: string, children: ReactNode) => (
    <section className="trade-form-section" id={id} key={id}>
      <div className="trade-form-section-heading"><span>{number}</span><div><h2>{title}</h2><p>{description}</p></div></div>
      <div className="trade-form-grid">{children}</div>
    </section>
  );

  const addEntry = () => setExtraEntries(rows => [...rows, { price: "", quantity: "", enteredAt: value("openedAt"), fee: "0" }]);
  const addExit = () => setPartialExits(rows => [...rows, { price: "", quantity: "", exitedAt: value("closedAt") || "", gross: "", fees: "0", net: "" }]);

  async function saveTrade(event?: FormEvent<HTMLFormElement>, asDraft = false) {
    event?.preventDefault();
    setSaving(true); setSaveError(""); setSaveNotice("");
    let createdTradeId: string | null = null;
    const updatingExisting = Boolean(recordId);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("Please sign in again before saving this trade.");
      if (!asDraft) {
        if (!value("account").trim()) throw new Error("Please enter the trading account name.");
        if (!value("market")) throw new Error("Please choose a market.");
        if (!value("instrument").trim()) throw new Error("Please enter the instrument or symbol.");
        if (!value("direction")) throw new Error("Please choose Long / Buy or Short / Sell.");
        if (!["Open", "Closed"].includes(value("status"))) throw new Error("Choose whether this is an Open or Closed trade before saving it as a completed trade.");
        if (!value("openedAt") || Number.isNaN(new Date(value("openedAt")).getTime())) throw new Error("Please enter a valid trade entry date and time.");
        if (isClosed && (!value("closedAt") || Number.isNaN(new Date(value("closedAt")).getTime()))) throw new Error("Please enter a valid time when this trade was fully closed.");
      }
      const userId = authData.user.id;
      const plannedPercent = numeric(value("plannedRiskPercent")) ?? calculations.plannedPercent;
      const actualPercent = numeric(value("actualRiskPercent")) ?? calculations.actualPercent;
      const overrideRR = numeric(value("riskRewardOverride"));
      const exitsForSave: ExitRow[] = partialExits.filter(row => row.price && row.quantity);
      if (isClosed && exitsForSave.length === 0 && value("exitPrice") && value("positionSize")) {
        exitsForSave.push({ price: value("exitPrice"), quantity: value("positionSize"), exitedAt: value("closedAt"), gross: value("grossResult"), fees: value("fees") || "0", net: value("netResult") });
      }
      const allExitNetValues = exitsForSave.map(row => numeric(row.net));
      const aggregatedNet = allExitNetValues.length && allExitNetValues.every(item => item !== null)
        ? allExitNetValues.reduce<number>((total, item) => total + (item as number), 0) : null;
      const allExitGrossValues = exitsForSave.map(row => numeric(row.gross));
      const aggregatedGross = allExitGrossValues.length && allExitGrossValues.every(item => item !== null)
        ? allExitGrossValues.reduce<number>((total, item) => total + (item as number), 0) : null;
      const aggregatedFees = exitsForSave.length ? exitsForSave.reduce((total, row) => total + Number(row.fees || 0), 0) : null;
      const exitQuantity = exitsForSave.reduce((total, row) => total + Number(row.quantity || 0), 0);
      const weightedExit = exitQuantity > 0 ? exitsForSave.reduce((total, row) => total + Number(row.price) * Number(row.quantity), 0) / exitQuantity : null;
      const tradePayload = {
        user_id: userId,
        account_name: value("account"),
        account_currency: (value("accountCurrency") || "USD").toUpperCase(),
        market: value("market"),
        instrument: value("instrument").trim().toUpperCase(),
        direction: value("direction"),
        status: asDraft ? "Draft" : value("status"),
        opened_at: dateValue(value("openedAt")),
        closed_at: isClosed ? dateValue(value("closedAt")) : null,
        analysis_timeframe: value("timeframe") || null,
        trading_session: value("session") || null,
        directional_bias: value("bias") || null,
        market_structure: value("structure") || null,
        liquidity_area: value("liquidity") || null,
        entry_confirmation: value("confirmation") || null,
        entry_reason: value("entryReason") || null,
        invalidation: value("invalidation") || null,
        market_context: value("contextNotes") || null,
        market_condition: value("marketCondition") || null,
        entry_method: value("entryMethod") || null,
        entry_order_type: value("orderType") || null,
        confidence_before: numeric(value("confidence")) ?? null,
        average_entry_price: numeric(value("entryPrice")),
        stop_price: numeric(value("stopPrice")),
        initial_target_price: numeric(value("targetPrice")),
        position_size: numeric(value("positionSize")),
        position_unit: value("positionUnit") || null,
        account_balance_before: numeric(value("accountBalance")),
        planned_risk_amount: numeric(value("plannedRisk")),
        planned_risk_percent: plannedPercent,
        actual_risk_amount: numeric(value("actualRisk")),
        actual_risk_percent: actualPercent,
        planned_risk_reward: numeric(value("plannedRR")),
        calculated_risk_reward: calculations.rr,
        risk_reward_override: overrideRR,
        gross_result: numeric(value("grossResult")) ?? aggregatedGross,
        net_result: numeric(value("netResult")) ?? aggregatedNet,
        result_currency: value("resultCurrency") || value("accountCurrency") || null,
        fees_total: numeric(value("fees")) ?? aggregatedFees,
        average_exit_price: numeric(value("exitPrice")) ?? weightedExit,
        exit_reason: value("exitReason") || null,
        execution_quality: value("execution") || null,
        management_behaviour: [value("managementBehaviour"), value("managementNotes")].filter(Boolean).join(" — ") || null,
        emotion_before: value("emotionBefore") || null,
        emotion_during: value("emotionDuring") || null,
        emotion_after: value("emotionAfter") || null,
        followed_plan: value("followedPlan") || null,
        made_mistake: value("madeMistake") === "Yes" ? true : value("madeMistake") === "No" ? false : null,
        discipline_notes: [value("disciplineNotes"), value("mistakeDetails")].filter(Boolean).join("\n\n") || null,
        outcome_notes: value("outcomeNotes") || null,
        what_went_well: value("whatWentWell") || null,
        lesson: value("lesson") || null,
        next_time: value("nextTime") || null
      };
      const saveResult = recordId
        ? await supabase.from("trading_journal_trades").update(tradePayload).eq("id", recordId).select("id").single()
        : await supabase.from("trading_journal_trades").insert(tradePayload).select("id").single();
      const { data: trade, error } = saveResult;
      if (error) throw error;
      createdTradeId = trade.id;
      setRecordId(trade.id);

      if (updatingExisting) {
        const cleanup = await Promise.all([
          supabase.from("trading_journal_entries").delete().eq("trade_id", trade.id),
          supabase.from("trading_journal_exits").delete().eq("trade_id", trade.id),
          supabase.from("trading_journal_mistakes").delete().eq("trade_id", trade.id)
        ]);
        const cleanupError = cleanup.find(result => result.error)?.error;
        if (cleanupError) throw cleanupError;
      }
      const entries: EntryRow[] = [];
      if (value("entryPrice") && value("positionSize")) entries.push({ price: value("entryPrice"), quantity: value("positionSize"), enteredAt: value("openedAt"), fee: "0" });
      entries.push(...extraEntries.filter(row => row.price && row.quantity));
      if (entries.length) {
        const { error: entryError } = await supabase.from("trading_journal_entries").insert(entries.map(row => ({
          trade_id: trade.id, user_id: userId, entered_at: dateValue(row.enteredAt || value("openedAt")),
          price: Number(row.price), quantity: Number(row.quantity), entry_fee: Number(row.fee || 0)
        })));
        if (entryError) throw entryError;
      }

      if (exitsForSave.length) {
        const { error: exitError } = await supabase.from("trading_journal_exits").insert(exitsForSave.map(row => ({
          trade_id: trade.id, user_id: userId, exited_at: dateValue(row.exitedAt || value("closedAt") || value("openedAt")),
          price: Number(row.price), quantity: Number(row.quantity), gross_result: numeric(row.gross),
          fees: Number(row.fees || 0), net_result: numeric(row.net)
        })));
        if (exitError) throw exitError;
      }

      if (value("madeMistake") === "Yes" && mistakeTypes.length) {
        const { error: mistakeError } = await supabase.from("trading_journal_mistakes").insert(mistakeTypes.map(type => ({
          trade_id: trade.id, user_id: userId, mistake_type: type,
          details: value("mistakeDetails") || null
        })));
        if (mistakeError) throw mistakeError;
      }

      const uploadWarnings: string[] = [];
      for (const [role, screenshotItem] of Object.entries(screenshots)) {
        const safeName = screenshotItem.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = userId + "/" + trade.id + "/" + role + "-" + crypto.randomUUID() + "-" + safeName;
        const { error: uploadError } = await supabase.storage.from("edge-trade-journal").upload(path, screenshotItem.file, { contentType: screenshotItem.file.type, upsert: false });
        if (uploadError) { uploadWarnings.push(screenshotItem.file.name); continue; }
        const { error: metadataError } = await supabase.from("trading_journal_screenshots").insert({
          trade_id: trade.id, user_id: userId, timeframe_role: role, storage_path: path,
          original_filename: screenshotItem.file.name, content_type: screenshotItem.file.type, file_size_bytes: screenshotItem.file.size
        });
        if (metadataError) {
          await supabase.storage.from("edge-trade-journal").remove([path]);
          uploadWarnings.push(screenshotItem.file.name);
        }
      }

      const refreshedScreenshotResult = await supabase.from("trading_journal_screenshots").select("id,timeframe_role,storage_path,original_filename").eq("trade_id", trade.id);
      if (!refreshedScreenshotResult.error) {
        const refreshed = await Promise.all((refreshedScreenshotResult.data || []).map(async row => {
          const { data: signed } = await supabase.storage.from("edge-trade-journal").createSignedUrl(row.storage_path, 60 * 60);
          return signed?.signedUrl ? { id: row.id, role: row.timeframe_role, filename: row.original_filename, url: signed.signedUrl } : null;
        }));
        setSavedScreenshots(refreshed.filter((item): item is SavedScreenshot => item !== null));
      }
      setScreenshots({});
      setBaselineSnapshot(JSON.stringify({ answers, mistakeTypes, extraEntries, partialExits, screenshotFiles: [] }));\n      setSaveNotice((asDraft ? "Draft saved successfully. You can continue editing it anytime from Trade History." : "Trade saved successfully to your Trading Journal.")
        + (uploadWarnings.length ? " Some screenshots could not be attached: " + uploadWarnings.join(", ") + "." : ""));
    } catch (error) {
      if (createdTradeId && !updatingExisting) {
        await supabase.from("trading_journal_trades").delete().eq("id", createdTradeId);
      }
      setSaveError(error instanceof Error ? error.message : "The trade could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!editingLoaded) return <div className="trade-history-empty">Loading your saved journal entry…</div>;

  return (
    <section className="add-trade-page">
      <button className="journal-back-link" type="button" onClick={onBack}>← Back to Trading Journal</button>
      <div className="add-trade-heading">
        <span className="section-kicker">YEMZY EDGE / TRADING JOURNAL / NEW ENTRY</span>
        <h1>{recordId ? "Review your saved trade." : "Record your trade."}</h1>
        <p>Capture what you knew, why you acted, how you managed the trade and what you learned.</p>
        <div className="add-trade-honesty"><strong>Save your progress whenever you need.</strong><span>Written notes and screenshots are optional. Calculations are automatic where the available information supports them; you can override the risk percentage and risk-to-reward figures.</span></div>
      </div>
      <nav className="trade-section-nav" aria-label="Trade journal sections">
        {[[ "basics", "Trade" ],[ "context", "Analysis" ],[ "risk", "Risk & execution" ],[ "result", "Outcome" ],[ "mindset", "Psychology" ],[ "learning", "Mistakes & lessons" ]].map(([id,label]) => (
          <button type="button" key={id} className={activeSection === id ? "active" : ""} onClick={() => { setActiveSection(id); document.getElementById("trade-section-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{label}</button>
        ))}
      </nav>
      <form className="add-trade-form" noValidate onSubmit={(event) => { event.preventDefault(); setShowSaveChoice(true); }}>
        {section("trade-section-basics","01","Trade details","Identify the account, instrument and basic trade information.",
          <>{field("account","Trading account",explainers.account,"e.g. Exness Live USD", "text", true)}{field("accountCurrency","Account currency","Currency used for this trading account.","USD")}{select("market","Market",choiceSets.market,explainers.market,true)}{field("instrument","Instrument / symbol",explainers.instrument,"e.g. EURUSD, BTCUSDT, NAS100","text",true)}{select("direction","Direction",choiceSets.direction,undefined,true)}{select("status","Trade status",choiceSets.status)}{field("openedAt","Entry date and time","Use the date and time you actually entered the trade.","","datetime-local",true)}{select("timeframe","Analysis timeframe",choiceSets.timeframe,explainers.timeframe)}{select("session","Trading session",choiceSets.session)}{select("entryMethod","How did you enter this trade?",choiceSets.entryMethod,"Choose the entry approach you actually used.")}</>
        )}
        {section("trade-section-context","02","Your analysis & trade idea","Capture the reasoning behind the decision before hindsight changes your memory.",
          <>{select("bias","Directional bias",choiceSets.bias,explainers.bias)}{select("structure","Market structure",choiceSets.structure,explainers.structure)}{select("marketCondition","Market condition",choiceSets.condition,"What was the broader market doing around entry?")}{select("liquidity","Liquidity / key area",choiceSets.liquidity)}{select("confirmation","Entry confirmation",choiceSets.confirmation,explainers.confirmation)}{area("entryReason","Why did you take this trade?",explainers.entryReason)}{area("invalidation","What would invalidate your idea?",explainers.invalidation)}{area("contextNotes","Additional market context (optional)","News, economic events, related assets, unusual volatility or anything else that influenced the decision.")}</>
        )}
        {section("trade-section-risk","03","Risk & Trade Management","Start with the few numbers that matter. You can add the extra details only when you need them.",
          <>
            {field("accountBalance","Account balance before entry","How much money was in the account before this trade? You can type ₦500,000, $1,000 or 5000.","e.g. ₦500,000")}
            {field("entryPrice","Entry price","The price where your position was opened.","","number")}
            {field("stopPrice","Stop loss price","The price where you planned to exit if the trade went against you.","","number")}
            {field("targetPrice","Target price","The price you hoped the trade would reach.","","number")}
            {field("positionSize","Position size / quantity","How much did you buy or sell? Example: 0.10 lots or 5 shares.","","number")}
            {field("positionUnit","Position unit","Examples: lots, shares, contracts, BTC or units.")}
            {field("plannedRisk","Planned risk amount","How much were you prepared to lose if the trade failed? Enter an amount in your account currency.","","number")}
            <div className="trade-field trade-field-wide">
              <span>EDGE calculations</span>
              <small>EDGE uses your balance and risk amount to calculate risk percentage. It calculates price-based risk-to-reward only when your entry, stop, target and direction support it. It will not guess profit or loss from prices alone.</small>
              <div className="trade-calculation-row"><strong>Planned risk</strong><b>{calculations.plannedPercent === null ? "Add balance and planned risk" : calculations.plannedPercent.toFixed(2) + "% of account balance"}</b></div>
              <div className="trade-calculation-row"><strong>Actual risk</strong><b>{calculations.actualPercent === null ? "Optional — add under advanced details" : calculations.actualPercent.toFixed(2) + "%"}</b></div>
              <div className="trade-calculation-row"><strong>Price-based risk / reward</strong><b>{calculations.rr === null ? "Add a valid entry, stop and target" : "1:" + calculations.rr.toFixed(2)}</b></div>
            </div>
            <details className="trade-advanced-details trade-field-wide">
              <summary>Advanced details (optional)</summary>
              <div className="trade-advanced-grid">
                {field("plannedRiskPercent","Planned risk percentage override","Use this only if you already know the percentage you want EDGE to record.","","number")}
                {field("actualRisk","Actual risk amount","Your real exposure if the stop was hit, if different from the plan.","","number")}
                {field("actualRiskPercent","Actual risk percentage override","Optional manual correction to EDGE's calculation.","","number")}
                {field("plannedRR","Your planned risk-to-reward","Your own planned R:R figure, if you calculated it.","","number")}
                {field("riskRewardOverride","Risk-to-reward override","Optional correction to the price-based calculation.","","number")}
                {select("orderType","Order type",choiceSets.orderType)}
                {select("execution","How well did you execute your plan?",choiceSets.execution,explainers.execution)}
                {select("managementBehaviour","How did you manage the trade?",choiceSets.management,explainers.management)}
                {area("managementNotes","Management details (optional)","For example, why you moved a stop, scaled in or exited early.")}
                {field("fees","Total fees / commission / funding","Enter total costs in your account currency, if known.","","number")}
                <div className="trade-field trade-field-wide"><span>Additional entries <em>Optional</em></span><small>Use this if you added to the position after the first entry.</small>{extraEntries.map((row,index) => <div className="trade-repeat-row" key={index}><input aria-label={"Entry "+(index+2)+" price"} type="number" step="any" placeholder="Entry price" value={row.price} onChange={e=>setExtraEntries(rows=>rows.map((r,i)=>i===index?{...r,price:e.target.value}:r))}/><input aria-label={"Entry "+(index+2)+" quantity"} type="number" step="any" placeholder="Quantity" value={row.quantity} onChange={e=>setExtraEntries(rows=>rows.map((r,i)=>i===index?{...r,quantity:e.target.value}:r))}/><input aria-label={"Entry "+(index+2)+" time"} type="datetime-local" value={row.enteredAt} onChange={e=>setExtraEntries(rows=>rows.map((r,i)=>i===index?{...r,enteredAt:e.target.value}:r))}/><button type="button" onClick={()=>setExtraEntries(rows=>rows.filter((_,i)=>i!==index))}>Remove</button></div>)}<button type="button" className="trade-secondary-button" onClick={addEntry}>+ Add another entry</button></div>
              </div>
            </details>
          </>
        )}
        {section("trade-section-result","04","Trade outcome","Open trades stay open. Add individual partial exits when you reduce or close a position.",
          <>{field("exitPrice","Average exit price","If you have multiple exits, EDGE also stores each partial close separately.","","number")}{field("closedAt","Fully closed date and time","Required when trade status is Closed.","","datetime-local",isClosed)}{field("grossResult","Gross profit / loss","Before fees and funding. Include a minus sign for a loss.","","number")}{field("netResult","Net realised profit / loss","After fees, commission and funding. This is your actual reported result.","","number")}{field("resultCurrency","Result currency","Use the account currency, e.g. USD or USDT.")}{field("fees","Fees / commission / funding","Total costs if known.","","number")}{area("exitReason","Why did you close or reduce the trade?","Optional reflection on the exit decision.")}{area("outcomeNotes","Extra outcome notes (optional)","Slippage, unusual conditions or anything else worth recording.")}<div className="trade-field trade-field-wide"><span>Partial closes / exits <em>Optional</em></span><small>Each exit is saved as a separate record, including its price, quantity, time and costs.</small>{partialExits.map((row,index)=><div className="trade-repeat-row" key={index}><input type="number" step="any" aria-label={"Exit "+(index+1)+" price"} placeholder="Exit price" value={row.price} onChange={e=>setPartialExits(rows=>rows.map((r,i)=>i===index?{...r,price:e.target.value}:r))}/><input type="number" step="any" aria-label={"Exit "+(index+1)+" quantity"} placeholder="Quantity" value={row.quantity} onChange={e=>setPartialExits(rows=>rows.map((r,i)=>i===index?{...r,quantity:e.target.value}:r))}/><input type="datetime-local" aria-label={"Exit "+(index+1)+" time"} value={row.exitedAt} onChange={e=>setPartialExits(rows=>rows.map((r,i)=>i===index?{...r,exitedAt:e.target.value}:r))}/><input type="number" step="any" aria-label={"Exit "+(index+1)+" net P/L"} placeholder="Net P/L" value={row.net} onChange={e=>setPartialExits(rows=>rows.map((r,i)=>i===index?{...r,net:e.target.value}:r))}/><button type="button" onClick={()=>setPartialExits(rows=>rows.filter((_,i)=>i!==index))}>Remove</button></div>)}<button type="button" className="trade-secondary-button" onClick={addExit}>+ Add partial close</button></div></>
        )}
        {!isClosed && <div className="trade-open-note"><strong>This trade is marked Open.</strong><span>Exit details can be added later. EDGE will not classify an open trade as a win or loss.</span></div>}
        {section("trade-section-mindset","05","Psychology & discipline","Notice your emotional state without judging yourself.",
          <>{select("confidence","How confident were you before entry? (1–10)",Array.from({length:10},(_,i)=>String(i+1)),"Rate your confidence at the time, not after seeing the result.")}{select("emotionBefore","How did you feel before entry?",choiceSets.emotion,explainers.psychology)}{select("emotionDuring","How did you feel during the trade?",choiceSets.emotion,explainers.psychology)}{select("emotionAfter","How did you feel after closing / reviewing?",choiceSets.emotion)}{select("followedPlan","Did you follow your trading plan?",choiceSets.yesNo)}{area("disciplineNotes","Extra psychology notes (optional)","Your selected answers are useful on their own. More writing is not required.")}</>
        )}
        {section("trade-section-learning","06","Mistakes, lessons & evidence","A loss is not automatically a mistake, and a win is not proof every decision was good.",
          <>{select("madeMistake","Do you believe you made a mistake?",choiceSets.yesNo,explainers.mistake)}{value("madeMistake")==="Yes" && <div className="trade-field trade-field-wide"><span>Which mistakes? <em>Select all that apply</em></span><small>You can record more than one mistake for the same trade.</small><div className="trade-mistake-options">{choiceSets.mistakeType.map(type=><label key={type}><input type="checkbox" checked={mistakeTypes.includes(type)} onChange={e=>setMistakeTypes(current=>e.target.checked?[...current,type]:current.filter(item=>item!==type))}/>{type}</label>)}</div>{area("mistakeDetails","Mistake details (optional)","A short explanation can help, but you may leave this blank.")}</div>}{area("whatWentWell","What did you do well? (optional)","Optional reflection — no written note is required.")}{area("lesson","What did this trade teach you? (optional)",explainers.lesson)}{area("nextTime","What will you do differently next time? (optional)","Optional improvement for a future trade.")}{screenshot("higher","Higher-timeframe screenshot (optional)","For the bigger picture, such as 4H, daily or weekly chart.")}{screenshot("middle","Middle-timeframe screenshot (optional)","For your setup and structure, such as 1H or 15m chart.")}{screenshot("lower","Lower-timeframe screenshot (optional)","For your entry and execution, such as 5m or 1m chart.")}</>
        )}
        {saveError && <div className="trade-save-error" role="alert">{saveError}</div>}
        {saveNotice && <div className="trade-preview-panel" role="status"><strong>{saveNotice}</strong><p>Your record is now stored in your private journal.</p><button type="button" className="trade-secondary-button" onClick={onBack}>Return to Trading Journal</button></div>}
        <div className="trade-form-actions">
          <button type="button" className="trade-secondary-button" onClick={onBack}>Exit form</button>
          {hasUnsavedChanges && <button type="button" className="journal-primary-button" disabled={saving || Boolean(saveNotice)} onClick={() => { setSaveError(""); setSaveNotice(""); setShowSaveChoice(true); }}>{saving ? "Saving securely…" : recordId ? "Save Changes" : "Save Trade"}</button>}
        </div>
        {showSaveChoice && <div className="trade-save-choice-backdrop">
          <section className="trade-save-choice" role="dialog" aria-modal="true" aria-labelledby="trade-save-choice-title">
            <button type="button" className="trade-save-choice-close" aria-label="Close save options" disabled={saving} onClick={() => setShowSaveChoice(false)}>×</button>
            <span className="section-kicker">SAVE YOUR JOURNAL</span>
            <h2 id="trade-save-choice-title">How would you like to save this trade?</h2>
            <p>Choose whether this is still a work in progress or a trade you want included in your journal records.</p>
            <button type="button" className="trade-save-option" disabled={saving} onClick={() => { setShowSaveChoice(false); void saveTrade(undefined, true); }}>
              <strong>Save as Draft</strong>
              <span>Keep it for later. Drafts stay out of the trading calendar and performance analytics.</span>
            </button>
            <button type="button" className="trade-save-option is-permanent" disabled={saving} onClick={() => { setShowSaveChoice(false); void saveTrade(undefined, false); }}>
              <strong>Save Permanently</strong>
              <span>Save this as an Open or Closed trade. It becomes part of your recorded trading history.</span>
            </button>
            {saving && <p className="trade-save-choice-saving">Saving securely…</p>}
          </section>
        </div>}
      </form>
    </section>
  );
}

export default AddTradeJournal;
