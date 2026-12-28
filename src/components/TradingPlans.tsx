import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

type FieldStatus = "found" | "not_specified" | "unclear";
type InterpretedField = { value: string | null; status: FieldStatus; evidence: string | null };
type PlanInterpretation = {
  summary: string;
  fields: Record<string, InterpretedField>;
  clarification_questions: string[];
  interpretation_notes: string;
};
type TradingPlan = {
  id: string;
  name: string;
  original_text: string;
  interpretation: PlanInterpretation | null;
  interpretation_status: "draft" | "review" | "confirmed";
  status: "active" | "paused" | "archived";
  version: number;
  updated_at: string;
  created_at: string;
};
type Props = { userId: string };

const fieldDefinitions = [
  ["market_instruments", "Markets & instruments"],
  ["session", "Trading session"],
  ["trading_style", "Trading style"],
  ["timeframes", "Timeframes"],
  ["entry_rules", "Entry conditions"],
  ["exit_rules", "Exit conditions"],
  ["risk_per_trade", "Risk per trade"],
  ["daily_loss_limit", "Daily loss limit"],
  ["trades_per_day", "Maximum trades per day"],
  ["consecutive_losses", "Consecutive-loss limit"],
  ["no_trade_conditions", "When not to trade"],
  ["indicators_tools", "Indicators & tools"],
  ["position_management", "Position management"],
  ["other_rules", "Other personal rules"],
] as const;

const writingGuides = [
  ["Markets & instruments", "What do you trade? Include the symbols or markets you focus on."],
  ["Trading session", "When do you trade? For example, London, New York, Asian session or specific hours."],
  ["Trading style & timeframes", "Scalping, day trading, swing trading, and the timeframes you use."],
  ["Entry conditions", "What must happen before you enter? Include confirmations and setup conditions."],
  ["Exit conditions", "How do you take profit, place stops, or decide a setup is invalid?"],
  ["Risk management", "Risk per trade, daily loss limit, trade limits and consecutive-loss limits."],
  ["No-trade conditions", "News, market conditions, emotions or situations that make you stay out."],
  ["Tools & indicators", "Indicators, chart tools, price-action concepts or other methods you rely on."],
  ["Other rules", "Any personal rule that matters to your process."],
];

function statusLabel(status: FieldStatus) {
  if (status === "found") return "Understood";
  if (status === "unclear") return "Needs clarification";
  return "Not specified";
}

function emptyField(): InterpretedField {
  return { value: null, status: "not_specified", evidence: null };
}

function displayValue(field: InterpretedField | undefined) {
  return field?.value?.trim() || "Not specified";
}

export default function TradingPlans({ userId }: Props) {
  const [plans, setPlans] = useState<TradingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<"list" | "write" | "review" | "detail">("list");
  const [draftName, setDraftName] = useState("");
  const [draftText, setDraftText] = useState("");
  const [interpretation, setInterpretation] = useState<PlanInterpretation | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<TradingPlan | null>(null);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("trading_plans")
      .select("id,name,original_text,interpretation,interpretation_status,status,version,updated_at,created_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    if (queryError) setError(queryError.message);
    else setPlans((data || []) as TradingPlan[]);
    setLoading(false);
  }, [userId]);

  useEffect(() => { void loadPlans(); }, [loadPlans]);

  const activeCount = useMemo(() => plans.filter((plan) => plan.status === "active").length, [plans]);
  const confirmedCount = useMemo(() => plans.filter((plan) => plan.interpretation_status === "confirmed").length, [plans]);

  function startNewPlan() {
    setDraftName("");
    setDraftText("");
    setInterpretation(null);
    setEditingId(null);
    setSelectedPlan(null);
    setError("");
    setNotice("");
    setView("write");
  }

  function startEditing(plan: TradingPlan) {
    setDraftName(plan.name);
    setDraftText(plan.original_text);
    setInterpretation(plan.interpretation);
    setEditingId(plan.id);
    setSelectedPlan(plan);
    setError("");
    setNotice("");
    setView("write");
  }

  async function interpretPlan() {
    if (draftText.trim().length < 10) {
      setError("Add a little more detail about your strategy before asking EDGE to interpret it.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const { data, error: invokeError } = await supabase.functions.invoke("interpret-trading-plan", {
      body: { plan_text: draftText.trim() },
    });
    if (invokeError) {
      setError(invokeError.message || "EDGE could not interpret this plan right now.");
      setBusy(false);
      return;
    }
    if (!data?.interpretation?.fields) {
      setError(data?.error || "EDGE returned an incomplete interpretation. Please try again.");
      setBusy(false);
      return;
    }
    setInterpretation(data.interpretation as PlanInterpretation);
    setView("review");
    setBusy(false);
  }

  function updateField(key: string, value: string) {
    setInterpretation((current) => {
      if (!current) return current;
      const previous = current.fields[key] || emptyField();
      return {
        ...current,
        fields: {
          ...current.fields,
          [key]: {
            ...previous,
            value: value.trim() ? value : null,
            status: value.trim() ? "found" : "not_specified",
          },
        },
      };
    });
  }

  async function savePlan(asDraft: boolean) {
    if (!draftText.trim()) {
      setError("Write your strategy before saving the plan.");
      return;
    }
    if (!asDraft && !interpretation) {
      setError("Interpret and review your plan before confirming it.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: saveError } = await supabase.rpc("save_trading_plan", {
      p_plan_id: editingId,
      p_name: draftName.trim() || "Untitled trading plan",
      p_original_text: draftText.trim(),
      p_interpretation: asDraft ? null : interpretation,
      p_interpretation_status: asDraft ? "draft" : "confirmed",
      p_status: selectedPlan?.status || "active",
    });
    if (saveError) {
      setError(saveError.message || "Your plan could not be saved.");
      setBusy(false);
      return;
    }
    setNotice(asDraft ? "Your draft has been saved." : "Your trading plan is confirmed and ready to use.");
    await loadPlans();
    setBusy(false);
    setView("list");
    setEditingId(null);
    setSelectedPlan(null);
  }

  async function changePlanStatus(plan: TradingPlan, status: TradingPlan["status"]) {
    setBusy(true);
    setError("");
    const { error: updateError } = await supabase.rpc("save_trading_plan", {
      p_plan_id: plan.id,
      p_name: plan.name,
      p_original_text: plan.original_text,
      p_interpretation: plan.interpretation,
      p_interpretation_status: plan.interpretation_status,
      p_status: status,
    });
    if (updateError) setError(updateError.message);
    else {
      setSelectedPlan({ ...plan, status, version: plan.version + 1 });
      await loadPlans();
    }
    setBusy(false);
  }


  async function deletePlan(plan: TradingPlan) {
    const confirmed = window.confirm(`Permanently delete "${plan.name}"? This cannot be undone. Any linked Companion will become independent, and past session/journal records will remain.`);
    if (!confirmed) return;
    setBusy(true);
    setError("");
    const { error: deleteError } = await supabase.from("trading_plans")
      .delete().eq("id", plan.id).eq("user_id", userId);
    if (deleteError) {
      setError(deleteError.message || "This trading plan could not be deleted.");
      setBusy(false);
      return;
    }
    setPlans((current) => current.filter((item) => item.id !== plan.id));
    setSelectedPlan(null);
    setEditingId(null);
    setNotice("Trading plan permanently deleted. Existing session records have been preserved.");
    setView("list");
    setBusy(false);
  }

  function openPlan(plan: TradingPlan) {
    setSelectedPlan(plan);
    setView("detail");
    setError("");
    setNotice("");
  }

  function backToList() {
    setView("list");
    setSelectedPlan(null);
    setEditingId(null);
    setError("");
    setNotice("");
  }

  return (
    <section className="plans-page">
      {view === "list" && (
        <>
          <div className="plans-heading">
            <div>
              <span className="section-kicker">YOUR STRATEGY. YOUR RULES.</span>
              <h1>Trading plans</h1>
              <p>Write your strategy naturally. EDGE will interpret it, then let you review and correct every detail.</p>
            </div>
            <button className="plans-primary-button" type="button" onClick={startNewPlan}>＋ Create a plan</button>
          </div>

          <div className="plans-principle">
            <span className="plans-principle-icon">✦</span>
            <div><strong>You define the strategy. EDGE learns what you mean.</strong><p>No compulsory template and no rules invented on your behalf. Your original writing stays preserved.</p></div>
          </div>

          <div className="plans-overview-stats">
            <article><span>YOUR PLANS</span><strong>{plans.length}</strong><small>All saved strategies</small></article>
            <article><span>ACTIVE PLANS</span><strong>{activeCount}</strong><small>Available to guide your process</small></article>
            <article><span>CONFIRMED</span><strong>{confirmedCount}</strong><small>Reviewed by you</small></article>
          </div>

          <div className="plans-list-heading"><div><span className="section-kicker">YOUR STRATEGIES</span><h2>Saved trading plans</h2></div><span>{plans.length} {plans.length === 1 ? "plan" : "plans"}</span></div>

          {error && <div className="plans-message is-error" role="alert">{error}</div>}
          {notice && <div className="plans-message" role="status">{notice}</div>}
          {loading ? (
            <div className="plans-empty"><span className="plans-loader" /><strong>Loading your plans…</strong></div>
          ) : plans.length ? (
            <div className="plans-grid">
              {plans.map((plan) => (
                <article className="trading-plan-card" key={plan.id}>
                  <div className="trading-plan-card-top">
                    <span className={"plan-status-pill " + plan.status}>{plan.status}</span>
                    <span className="plan-version">VERSION {plan.version}</span>
                  </div>
                  <button className="plan-card-open" type="button" onClick={() => openPlan(plan)}>
                    <strong>{plan.name}</strong>
                    <span>{plan.original_text.slice(0, 155)}{plan.original_text.length > 155 ? "…" : ""}</span>
                  </button>
                  <div className="trading-plan-card-bottom">
                    <span className={plan.interpretation_status === "confirmed" ? "plan-confirmed" : "plan-unconfirmed"}>
                      {plan.interpretation_status === "confirmed" ? "✓ EDGE interpretation confirmed" : "Draft · Not yet confirmed"}
                    </span>
                    <button type="button" onClick={() => openPlan(plan)} aria-label={"Open " + plan.name}>View plan ↗</button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="plans-empty">
              <span className="plans-empty-icon">▤</span>
              <strong>Your trading plans will live here.</strong>
              <p>Start with the strategy you already use. You can write it in your own words; EDGE will organise what it understands.</p>
              <button className="plans-primary-button" type="button" onClick={startNewPlan}>Create your first plan</button>
            </div>
          )}
        </>
      )}

      {view === "write" && (
        <div className="plan-editor">
          <button className="plans-back-link" type="button" onClick={backToList}>← Back to trading plans</button>
          <div className="plans-editor-heading"><span className="section-kicker">STEP 1 · WRITE YOUR STRATEGY</span><h1>{editingId ? "Update your trading plan" : "Describe your trading strategy."}</h1><p>Write naturally, in your own format. These prompts are guidance only; you do not have to fill every topic.</p></div>
          <label className="plans-field-label" htmlFor="trading-plan-name">Plan name <span>Optional</span></label>
          <input id="trading-plan-name" className="plans-text-input" value={draftName} onChange={(event) => setDraftName(event.target.value)} placeholder="e.g. London session liquidity strategy" maxLength={100} />
          <div className="plan-writing-layout">
            <div className="plan-writing-main">
              <label className="plans-field-label" htmlFor="trading-plan-description">Your strategy <span>Write freely</span></label>
              <textarea id="trading-plan-description" className="plans-writing-area" value={draftText} onChange={(event) => { setDraftText(event.target.value); setInterpretation(null); }} placeholder={"Describe how you trade, what you look for, when you enter and how you manage risk…"} rows={12} maxLength={20000} />
              <div className="plans-writing-footer"><span>Your words are kept as your original plan.</span><span>{draftText.length.toLocaleString()} / 20,000</span></div>
              <div className="plans-editor-actions">
                {!editingId && <button className="plans-secondary-button" type="button" disabled={busy || !draftText.trim()} onClick={() => savePlan(true)}>Save as draft</button>}
                <button className="plans-primary-button" type="button" disabled={busy || !draftText.trim()} onClick={interpretPlan}>{busy ? "EDGE is interpreting…" : "✦ Interpret my plan"}</button>
              </div>
              {error && <div className="plans-message is-error" role="alert">{error}</div>}
            </div>
            <aside className="plan-writing-guide">
              <span className="section-kicker">HELP EDGE UNDERSTAND</span>
              <h2>What should I cover?</h2>
              <p>Use these as reminders while writing. They are not required fields.</p>
              {writingGuides.map(([title, description], index) => (
                <div className="plan-guide-item" key={title}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{title}</strong><p>{description}</p></div></div>
              ))}
            </aside>
          </div>
        </div>
      )}

      {view === "review" && interpretation && (
        <div className="plan-review">
          <button className="plans-back-link" type="button" onClick={() => setView("write")}>← Back to your writing</button>
          <div className="plans-editor-heading"><span className="section-kicker">STEP 2 · REVIEW EDGE'S UNDERSTANDING</span><h1>Here is what EDGE understood.</h1><p>Correct anything that is wrong, add what EDGE missed, and leave anything blank if it does not apply to your strategy.</p></div>
          <div className="plan-review-summary"><span>✦</span><div><strong>EDGE's understanding</strong><p>{interpretation.summary}</p></div></div>
          <div className="plan-review-grid">
            {fieldDefinitions.map(([key, label]) => {
              const field = interpretation.fields[key] || emptyField();
              return (
                <label className="plan-review-field" key={key}>
                  <span className="plan-review-field-top"><strong>{label}</strong><small className={"interpretation-state " + field.status}>{statusLabel(field.status)}</small></span>
                  <textarea rows={2} value={field.value || ""} placeholder="Not specified — add a rule if you have one" onChange={(event) => updateField(key, event.target.value)} />
                  {field.evidence && <small className="plan-evidence">From your writing: “{field.evidence}”</small>}
                </label>
              );
            })}
          </div>
          {interpretation.clarification_questions?.length > 0 && (
            <div className="plan-clarifications"><strong>EDGE needs a little clarification</strong><p>These points were not clear enough to interpret confidently. You can correct the fields above or leave them unspecified.</p><ul>{interpretation.clarification_questions.map((question, index) => <li key={index}>{question}</li>)}</ul></div>
          )}
          <div className="plan-original-preview"><span className="section-kicker">YOUR ORIGINAL WRITING · PRESERVED</span><p>{draftText}</p></div>
          <div className="plans-editor-actions">
            <button className="plans-secondary-button" type="button" onClick={() => setView("write")}>Edit original writing</button>
            <button className="plans-primary-button" type="button" disabled={busy} onClick={() => savePlan(false)}>{busy ? "Saving confirmed plan…" : "✓ Confirm and save plan"}</button>
          </div>
          {error && <div className="plans-message is-error" role="alert">{error}</div>}
        </div>
      )}

      {view === "detail" && selectedPlan && (
        <div className="plan-detail">
          <button className="plans-back-link" type="button" onClick={backToList}>← Back to trading plans</button>
          <div className="plans-heading">
            <div><span className="section-kicker">YOUR TRADING STRATEGY · VERSION {selectedPlan.version}</span><h1>{selectedPlan.name}</h1><p>Your original strategy and EDGE's reviewed interpretation.</p></div>
            <button className="plans-primary-button" type="button" onClick={() => startEditing(selectedPlan)}>Edit plan</button>
          </div>
          <div className="plan-detail-controls">
            <span className={"plan-status-pill " + selectedPlan.status}>{selectedPlan.status}</span>
            {selectedPlan.status !== "active" && <button type="button" disabled={busy} onClick={() => changePlanStatus(selectedPlan, "active")}>Set active</button>}
            {selectedPlan.status === "active" && <button type="button" disabled={busy} onClick={() => changePlanStatus(selectedPlan, "paused")}>Pause plan</button>}
            {selectedPlan.status !== "archived" && <button type="button" disabled={busy} onClick={() => changePlanStatus(selectedPlan, "archived")}>Archive</button>}
            <button type="button" className="plan-delete-button" disabled={busy} onClick={() => void deletePlan(selectedPlan)}>Delete permanently</button>
          </div>
          {selectedPlan.interpretation ? (
            <>
              <div className="plan-review-summary"><span>✦</span><div><strong>Confirmed interpretation</strong><p>{selectedPlan.interpretation.summary}</p></div></div>
              <div className="plan-detail-fields">
                {fieldDefinitions.map(([key, label]) => <article key={key}><span>{label}</span><strong>{displayValue(selectedPlan.interpretation?.fields?.[key])}</strong></article>)}
              </div>
            </>
          ) : <div className="plans-message">This plan is still a draft. Interpret it and review EDGE's understanding before using it as a confirmed rule set.</div>}
          <div className="plan-original-preview"><span className="section-kicker">ORIGINAL PLAN · EXACT WORDING</span><p>{selectedPlan.original_text}</p></div>
          {error && <div className="plans-message is-error" role="alert">{error}</div>}
        </div>
      )}
    </section>
  );
}
