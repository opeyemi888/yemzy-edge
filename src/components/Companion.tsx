import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { supabase } from "../lib/supabase";

type Plan = {
  id: string;
  name: string;
  interpretation_status: "draft" | "confirmed";
  status: "active" | "paused" | "archived";
  version: number;
  interpretation: Record<string, unknown> | null;
};

type Question = { id: string; prompt: string; required: boolean };
type Section = { id: string; title: string; questions: Question[] };
type Definition = { sections: Section[]; risk_rules?: string[] };
type Companion = {
  id: string;
  name: string;
  description: string;
  source_mode: "plan" | "independent";
  linked_plan_id: string | null;
  definition: Definition;
  status: "active" | "archived";
  version: number;
  updated_at: string;
};
type SessionRecord = {
  id: string;
  companion_id: string | null;
  device_id: string;
  companion_version: number;
  companion_snapshot: {
    id: string;
    name: string;
    source_mode: "plan" | "independent";
    linked_plan_id: string | null;
    version: number;
    definition: Definition;
  };
  linked_plan_id: string | null;
  plan_version: number | null;
  plan_snapshot: { id: string; name: string; version: number; interpretation: Record<string, unknown> | null } | null;
  status: "active" | "completed" | "cancelled";
  started_at: string;
  ended_at: string | null;
};
type SessionEvent = { id: string; session_id: string; user_id: string; event_type: "rule_override"; message: string; created_at: string };
type Answer = {
  id?: string;
  session_id: string;
  user_id: string;
  question_id: string;
  question_text: string;
  answer: "yes" | "no" | "not_yet";
  note?: string;
  answered_at: string;
};

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `q-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getDeviceId() {
  const key = "yemzy-edge-companion-device";
  let value = window.localStorage.getItem(key);
  if (!value) {
    value = makeId();
    window.localStorage.setItem(key, value);
  }
  return value;
}

function emptyDefinition(): Definition {
  return { sections: [{ id: makeId(), title: "Checklist", questions: [{ id: makeId(), prompt: "", required: true }] }], risk_rules: [] };
}

function questionList(definition?: Definition | null) {
  return (definition?.sections || []).flatMap((section) => section.questions || []);
}

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function FloatingCompanion({ children, progress }: { children: ReactNode; progress: string }) {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  useEffect(() => () => { if (pipWindow && !pipWindow.closed) pipWindow.close(); }, [pipWindow]);
  const [expanded, setExpanded] = useState(false);
  const [position, setPosition] = useState(() => {
    try { return JSON.parse(window.localStorage.getItem("yemzy-edge-companion-pip-position") || '{"x":16,"y":16}') as {x:number;y:number}; }
    catch { return { x: 16, y: 16 }; }
  });
  const dragOrigin = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const didDrag = useRef(false);

  function startDrag(event: PointerEvent<HTMLElement>) {
    didDrag.current = false;
    dragOrigin.current = { x: event.clientX, y: event.clientY, left: position.x, top: position.y };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    if (!dragOrigin.current || !pipWindow) return;
    if (Math.abs(event.clientX - dragOrigin.current.x) > 4 || Math.abs(event.clientY - dragOrigin.current.y) > 4) didDrag.current = true;
    const next = {
      x: Math.max(8, Math.min(pipWindow.innerWidth - 64, dragOrigin.current.left + event.clientX - dragOrigin.current.x)),
      y: Math.max(8, Math.min(pipWindow.innerHeight - 64, dragOrigin.current.top + event.clientY - dragOrigin.current.y)),
    };
    setPosition(next);
    window.localStorage.setItem("yemzy-edge-companion-pip-position", JSON.stringify(next));
  }

  function stopDrag() { dragOrigin.current = null; }

  async function openFloating() {
    const pip = (window as Window & {
      documentPictureInPicture?: { requestWindow: (options?: { width?: number; height?: number }) => Promise<Window> };
    }).documentPictureInPicture;
    if (!pip?.requestWindow) {
      setUnsupported(true);
      return;
    }
    try {
      const nextWindow = await pip.requestWindow({ width: 360, height: 520 });
      nextWindow.document.title = "YEMZY EDGE Companion";
      nextWindow.document.body.className = "edge-companion-pip-body";
      document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
        nextWindow.document.head.appendChild(node.cloneNode(true));
      });
      nextWindow.addEventListener("pagehide", () => setPipWindow(null), { once: true });
      setPipWindow(nextWindow);
    } catch {
      setUnsupported(true);
    }
  }

  return (
    <>
      {(window as Window & { EdgeAndroid?: { activateCompanion: () => void; deactivateCompanion: () => void } }).EdgeAndroid && (
        <button className="companion-floating-launch" type="button" onClick={() => (window as Window & { EdgeAndroid?: { activateCompanion: () => void } }).EdgeAndroid?.activateCompanion()}>
          <span aria-hidden="true">✦</span> Activate Android floating Companion
        </button>
      )}
      <button className="companion-floating-launch" type="button" onClick={() => void openFloating()}>
        <span aria-hidden="true">↗</span> Open desktop floating Companion
      </button>
      {unsupported && <p className="companion-inline-note">Floating mode isn't available in this browser. Keep this Companion open here or use a supported desktop browser.</p>}
      {pipWindow && createPortal(
        <div className="companion-pip-stage">
          {expanded ? (
            <section className="companion-pip-panel" style={{ left: Math.min(position.x, Math.max(8, pipWindow.innerWidth - 340)), top: Math.min(position.y, Math.max(8, pipWindow.innerHeight - 480)) }}>
              <header className="companion-pip-drag" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag}>
                <span><i /> YEMZY EDGE · {progress}</span>
                <span className="companion-pip-controls">
                  <button type="button" onClick={() => setExpanded(false)} aria-label="Collapse Companion">−</button>
                  <button type="button" onClick={() => { pipWindow.close(); setPipWindow(null); }} aria-label="Close floating Companion">×</button>
                </span>
              </header>
              <div className="companion-pip-scroll">{children}</div>
            </section>
          ) : (
            <button
              type="button"
              className="companion-pip-bubble"
              style={{ left: Math.min(position.x, Math.max(8, pipWindow.innerWidth - 64)), top: Math.min(position.y, Math.max(8, pipWindow.innerHeight - 64)) }}
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={stopDrag}
              onPointerCancel={stopDrag}
              onClick={() => { if (didDrag.current) { didDrag.current = false; return; } setExpanded(true); }}
              aria-label="Expand YEMZY EDGE Companion"
            ><span>Y</span><small>{progress}</small></button>
          )}
        </div>,
        pipWindow.document.body
      )}
    </>
  );
}

export default function Companion({ userId }: { userId: string }) {
  const [deviceId] = useState(getDeviceId);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [activeSession, setActiveSession] = useState<SessionRecord | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const [historyEvents, setHistoryEvents] = useState<SessionEvent[]>([]);
  const [overrideReason, setOverrideReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<"list" | "editor" | "session" | "history">("list");
  const [editing, setEditing] = useState<Companion | null>(null);
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [historyAnswers, setHistoryAnswers] = useState<Answer[]>([]);
  const [selectedHistory, setSelectedHistory] = useState<SessionRecord | null>(null);
  const [planChanged, setPlanChanged] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sourceMode, setSourceMode] = useState<"plan" | "independent">("independent");
  const [linkedPlanId, setLinkedPlanId] = useState("");
  const [sections, setSections] = useState<Section[]>(emptyDefinition().sections);
  const [riskRulesText, setRiskRulesText] = useState("");

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError("");
    const [planResult, companionResult, sessionResult] = await Promise.all([
      supabase.from("trading_plans").select("id,name,interpretation_status,status,version,interpretation").eq("user_id", userId).order("updated_at", { ascending: false }),
      supabase.from("edge_companions").select("id,name,description,source_mode,linked_plan_id,definition,status,version,updated_at").eq("user_id", userId).order("updated_at", { ascending: false }),
      supabase.from("edge_companion_sessions").select("id,companion_id,device_id,companion_version,companion_snapshot,linked_plan_id,plan_version,plan_snapshot,status,started_at,ended_at").eq("user_id", userId).eq("device_id", deviceId).eq("status", "active").maybeSingle(),
    ]);
    if (planResult.error) setError(planResult.error.message);
    else setPlans((planResult.data || []) as Plan[]);
    if (companionResult.error) setError(companionResult.error.message);
    else setCompanions((companionResult.data || []) as Companion[]);
    if (sessionResult.error) setError(sessionResult.error.message);
    const session = sessionResult.data as SessionRecord | null;
    setActiveSession(session);
    if (session) {
      setView("session");
      const { data, error: answerError } = await supabase.from("edge_companion_session_answers")
        .select("id,session_id,user_id,question_id,question_text,answer,note,answered_at")
        .eq("session_id", session.id).order("answered_at", { ascending: true });
      if (answerError) setError(answerError.message);
      else setAnswers(Object.fromEntries(((data || []) as Answer[]).map((item) => [item.question_id, item])));
      const { data: eventData, error: eventError } = await supabase.from("edge_companion_session_events")
        .select("id,session_id,user_id,event_type,message,created_at")
        .eq("session_id", session.id).order("created_at", { ascending: true });
      if (eventError) setError(eventError.message);
      else setEvents((eventData || []) as SessionEvent[]);
      if (session.linked_plan_id && session.plan_version) {
        const { data: latestPlan } = await supabase.from("trading_plans").select("version").eq("id", session.linked_plan_id).maybeSingle();
        setPlanChanged(Boolean(latestPlan && latestPlan.version !== session.plan_version));
      } else setPlanChanged(false);
    } else {
      setAnswers({});
      setEvents([]);
      setPlanChanged(false);
      setView("list");
    }
    setLoading(false);
  }, [deviceId, userId]);

  useEffect(() => { void loadWorkspace(); }, [loadWorkspace]);

  function resetEditor() {
    setEditing(null);
    setName("");
    setDescription("");
    setSourceMode("independent");
    setLinkedPlanId("");
    setSections(emptyDefinition().sections);
    setRiskRulesText("");
    setError("");
    setNotice("");
    setView("editor");
  }

  function editCompanion(companion: Companion) {
    setEditing(companion);
    setName(companion.name);
    setDescription(companion.description || "");
    setSourceMode(companion.source_mode);
    setLinkedPlanId(companion.linked_plan_id || "");
    setSections(companion.definition?.sections?.length ? companion.definition.sections : emptyDefinition().sections);
    setRiskRulesText((companion.definition?.risk_rules || []).join("\n"));
    setError("");
    setNotice("");
    setView("editor");
  }

  function updateSection(sectionId: string, patch: Partial<Section>) {
    setSections((current) => current.map((section) => section.id === sectionId ? { ...section, ...patch } : section));
  }

  function addSection() {
    setSections((current) => [...current, { id: makeId(), title: "New section", questions: [{ id: makeId(), prompt: "", required: true }] }]);
  }

  function addQuestion(sectionId: string) {
    setSections((current) => current.map((section) => section.id === sectionId
      ? { ...section, questions: [...section.questions, { id: makeId(), prompt: "", required: true }] }
      : section));
  }

  function updateQuestion(sectionId: string, questionId: string, patch: Partial<Question>) {
    setSections((current) => current.map((section) => section.id === sectionId
      ? { ...section, questions: section.questions.map((question) => question.id === questionId ? { ...question, ...patch } : question) }
      : section));
  }

  function removeQuestion(sectionId: string, questionId: string) {
    setSections((current) => current.map((section) => section.id === sectionId
      ? { ...section, questions: section.questions.filter((question) => question.id !== questionId) }
      : section));
  }

  function moveQuestion(sectionId: string, questionId: string, direction: -1 | 1) {
    setSections((current) => current.map((section) => {
      if (section.id !== sectionId) return section;
      const index = section.questions.findIndex((question) => question.id === questionId);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= section.questions.length) return section;
      const questions = [...section.questions];
      [questions[index], questions[nextIndex]] = [questions[nextIndex], questions[index]];
      return { ...section, questions };
    }));
  }

  function moveSection(sectionId: string, direction: -1 | 1) {
    setSections((current) => {
      const index = current.findIndex((section) => section.id === sectionId);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  }

  function duplicateCompanion(companion: Companion) {
    setEditing(null);
    setName(`Copy of ${companion.name}`.slice(0, 80));
    setDescription(companion.description || "");
    setSourceMode(companion.source_mode);
    setLinkedPlanId(companion.linked_plan_id || "");
    setSections((companion.definition?.sections || []).map((section) => ({
      ...section,
      id: makeId(),
      questions: (section.questions || []).map((question) => ({ ...question, id: makeId() })),
    })));
    setRiskRulesText((companion.definition?.risk_rules || []).join("\n"));
    setError("");
    setNotice("");
    setView("editor");
  }

  async function saveCompanion() {
    const cleanSections = sections.map((section) => ({
      ...section,
      title: section.title.trim(),
      questions: section.questions.filter((question) => question.prompt.trim()).map((question) => ({ ...question, prompt: question.prompt.trim() })),
    })).filter((section) => section.title && section.questions.length);
    if (!name.trim()) { setError("Give your Companion a name first."); return; }
    if (!cleanSections.length) { setError("Add at least one checklist question before saving."); return; }
    if (sourceMode === "plan" && !linkedPlanId) { setError("Choose a confirmed trading plan."); return; }
    setBusy(true);
    setError("");
    setNotice("");
    const { error: saveError } = await supabase.rpc("save_edge_companion", {
      p_companion_id: editing?.id || null,
      p_name: name.trim(),
      p_description: description.trim(),
      p_source_mode: sourceMode,
      p_linked_plan_id: sourceMode === "plan" ? linkedPlanId : null,
      p_definition: { sections: cleanSections, risk_rules: riskRulesText.split("\n").map((rule) => rule.trim()).filter(Boolean) },
      p_status: editing?.status || "active",
    });
    if (saveError) setError(saveError.message);
    else {
      setNotice("Your Companion has been saved. Changes will apply to your next session.");
      await loadWorkspace();
      setView("list");
    }
    setBusy(false);
  }


  async function deleteCompanion(companion: Companion) {
    const confirmed = window.confirm(`Permanently delete "${companion.name}"? This cannot be undone. Past and active session records, answers and journal entries will be preserved as historical records.`);
    if (!confirmed) return;
    setBusy(true);
    setError("");
    const { error: deleteError } = await supabase.from("edge_companions")
      .delete().eq("id", companion.id).eq("user_id", userId);
    if (deleteError) {
      setError(deleteError.message || "This Companion could not be deleted.");
      setBusy(false);
      return;
    }
    setCompanions((current) => current.filter((item) => item.id !== companion.id));
    setNotice("Companion permanently deleted. Its session history and recorded answers have been preserved.");
    setBusy(false);
  }

  async function startSession(companion: Companion) {
    if (activeSession) { setError("Finish your active Companion session before starting another on this device."); return; }
    setBusy(true);
    setError("");
    setNotice("");
    const { data, error: startError } = await supabase.rpc("start_edge_companion_session", {
      p_companion_id: companion.id,
      p_device_id: deviceId,
    });
    if (startError) {
      setError(startError.message);
      setBusy(false);
      return;
    }
    const { data: session, error: sessionError } = await supabase.from("edge_companion_sessions")
      .select("id,companion_id,device_id,companion_version,companion_snapshot,linked_plan_id,plan_version,plan_snapshot,status,started_at,ended_at")
      .eq("id", data).single();
    if (sessionError) setError(sessionError.message);
    else {
      setActiveSession(session as SessionRecord);
      setAnswers({});
      setEvents([]);
      setOverrideReason("");
      setPlanChanged(false);
      setView("session");
    }
    setBusy(false);
  }

  async function recordAnswer(question: Question, answer: Answer["answer"]) {
    if (!activeSession) return;
    const record: Answer = {
      session_id: activeSession.id,
      user_id: userId,
      question_id: question.id,
      question_text: question.prompt,
      answer,
      answered_at: new Date().toISOString(),
    };
    const { error: answerError } = await supabase.from("edge_companion_session_answers")
      .upsert(record, { onConflict: "session_id,question_id" });
    if (answerError) { setError(answerError.message); return; }
    setAnswers((current) => ({ ...current, [question.id]: record }));
  }

  async function recordOverride() {
    if (!activeSession) return;
    if (overrideReason.trim().length < 5) {
      setError("Add a short reason before recording a rule override.");
      return;
    }
    setBusy(true);
    setError("");
    const { data, error: eventError } = await supabase.from("edge_companion_session_events").insert({
      session_id: activeSession.id,
      user_id: userId,
      event_type: "rule_override",
      message: overrideReason.trim(),
    }).select("id,session_id,user_id,event_type,message,created_at").single();
    if (eventError) setError(eventError.message);
    else {
      setEvents((current) => [...current, data as SessionEvent]);
      setOverrideReason("");
      setNotice("Your decision to override an unmet rule has been recorded. EDGE has not verified or placed a trade.");
    }
    setBusy(false);
  }

  async function finishSession(status: "completed" | "cancelled" = "completed") {
    if (!activeSession) return;
    setBusy(true);
    const { error: finishError } = await supabase.rpc("end_edge_companion_session", {
      p_session_id: activeSession.id,
      p_status: status,
    });
    if (finishError) setError(finishError.message);
    else {
      setActiveSession(null);
      setAnswers({});
      setEvents([]);
      setOverrideReason("");
      setPlanChanged(false);
      setView("list");
      setNotice(status === "completed" ? "Companion session completed. Your answers are saved in session history." : "Companion session cancelled. Your answers remain in history.");
      await loadWorkspace();
    }
    setBusy(false);
  }

  async function openHistory() {
    setSelectedHistory(null);
    setHistoryAnswers([]);
    setHistoryEvents([]);
    const { data, error: historyError } = await supabase.from("edge_companion_sessions")
      .select("id,companion_id,device_id,companion_version,companion_snapshot,linked_plan_id,plan_version,plan_snapshot,status,started_at,ended_at")
      .eq("user_id", userId).order("started_at", { ascending: false }).limit(100);
    if (historyError) setError(historyError.message);
    else setHistory((data || []) as SessionRecord[]);
    setView("history");
  }

  async function inspectHistorySession(session: SessionRecord) {
    setSelectedHistory(session);
    const { data, error: historyError } = await supabase.from("edge_companion_session_answers")
      .select("id,session_id,user_id,question_id,question_text,answer,note,answered_at")
      .eq("session_id", session.id).order("answered_at", { ascending: true });
    if (historyError) setError(historyError.message);
    else setHistoryAnswers((data || []) as Answer[]);
    const { data: eventData, error: eventError } = await supabase.from("edge_companion_session_events")
      .select("id,session_id,user_id,event_type,message,created_at")
      .eq("session_id", session.id).order("created_at", { ascending: true });
    if (eventError) setError(eventError.message);
    else setHistoryEvents((eventData || []) as SessionEvent[]);
  }

  async function changeStatus(companion: Companion, status: "active" | "archived") {
    setBusy(true);
    setError("");
    const { error: updateError } = await supabase.rpc("save_edge_companion", {
      p_companion_id: companion.id,
      p_name: companion.name,
      p_description: companion.description || "",
      p_source_mode: companion.source_mode,
      p_linked_plan_id: companion.linked_plan_id,
      p_definition: companion.definition,
      p_status: status,
    });
    if (updateError) setError(updateError.message);
    else await loadWorkspace();
    setBusy(false);
  }

  const currentQuestions = useMemo(() => questionList(activeSession?.companion_snapshot.definition), [activeSession]);
  const requiredQuestions = currentQuestions.filter((question) => question.required);
  const requiredYes = requiredQuestions.filter((question) => answers[question.id]?.answer === "yes").length;
  const allRequiredYes = requiredYes === requiredQuestions.length;
  const answeredCount = currentQuestions.filter((question) => answers[question.id]).length;

  if (loading) return <section className="companion-page"><div className="companion-loading"><span className="companion-spinner" /> Loading your Companions…</div></section>;

  if (view === "editor") {
    const confirmedPlans = plans.filter((plan) => plan.interpretation_status === "confirmed" && plan.status === "active");
    return (
      <section className="companion-page">
        <button className="companion-back" type="button" onClick={() => setView("list")}>← Back to Companions</button>
        <div className="companion-heading"><div><span className="section-kicker">COMPANION STUDIO</span><h1>{editing ? "Edit your Companion" : "Create your Companion"}</h1><p>Build an interactive checklist from your own trading rules. EDGE will not invent conditions for you.</p></div></div>
        {error && <div className="companion-message is-error" role="alert">{error}</div>}
        {activeSession && <div className="companion-message">Your current session keeps the Companion and plan versions it started with. Any changes you save here will apply to your next session.</div>}
        <div className="companion-editor-card">
          <label className="companion-label">Companion name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="e.g. London Session Companion" /></label>
          <label className="companion-label">Description <span>Optional</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={2} placeholder="What should this Companion help you check?" /></label>
          <div className="companion-label">How would you like to build it?</div>
          <div className="companion-source-options">
            <button type="button" className={sourceMode === "plan" ? "selected" : ""} onClick={() => setSourceMode("plan")}><strong>From a trading plan</strong><span>Connect a confirmed strategy and build its checklist.</span></button>
            <button type="button" className={sourceMode === "independent" ? "selected" : ""} onClick={() => { setSourceMode("independent"); setLinkedPlanId(""); }}><strong>Independently</strong><span>Create your own rules without linking a plan.</span></button>
          </div>
          {sourceMode === "plan" && (
            <label className="companion-label">Confirmed trading plan
              <select value={linkedPlanId} onChange={(event) => setLinkedPlanId(event.target.value)}>
                <option value="">Choose a confirmed plan</option>
                {confirmedPlans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name} · v{plan.version}</option>)}
              </select>
              {!confirmedPlans.length && <small>You don't have a confirmed plan yet. You can create an independent Companion instead.</small>}
            </label>
          )}
        </div>

        <div className="companion-builder-heading"><div><span className="section-kicker">YOUR QUESTIONS</span><h2>Build your checklist</h2><p>Write questions exactly as you want to see them while analysing your chart.</p></div><button type="button" className="companion-outline-button" onClick={addSection}>＋ Add section</button></div>
        <div className="companion-sections">
          {sections.map((section, sectionIndex) => (
            <article className="companion-section-editor" key={section.id}>
              <div className="companion-section-top"><span>SECTION {String(sectionIndex + 1).padStart(2, "0")}</span><div className="companion-section-actions"><button type="button" onClick={() => moveSection(section.id, -1)} aria-label="Move section up">↑</button><button type="button" onClick={() => moveSection(section.id, 1)} aria-label="Move section down">↓</button><button type="button" onClick={() => setSections((current) => current.length > 1 ? current.filter((item) => item.id !== section.id) : current)}>Remove section</button></div></div>
              <input className="companion-section-title" value={section.title} onChange={(event) => updateSection(section.id, { title: event.target.value })} maxLength={80} aria-label="Section title" />
              {section.questions.map((question, questionIndex) => (
                <div className="companion-question-editor" key={question.id}>
                  <span className="companion-question-number">{questionIndex + 1}</span>
                  <input value={question.prompt} onChange={(event) => updateQuestion(section.id, question.id, { prompt: event.target.value })} maxLength={500} placeholder="e.g. Has a valid MSS appeared?" aria-label="Checklist question" />
                  <label className="companion-required-toggle"><input type="checkbox" checked={question.required} onChange={(event) => updateQuestion(section.id, question.id, { required: event.target.checked })} /> Required</label>
                  <div className="companion-question-controls"><button type="button" onClick={() => moveQuestion(section.id, question.id, -1)} aria-label="Move question up">↑</button><button type="button" onClick={() => moveQuestion(section.id, question.id, 1)} aria-label="Move question down">↓</button></div>
                  <button type="button" className="companion-remove-question" onClick={() => removeQuestion(section.id, question.id)} aria-label="Remove question">×</button>
                </div>
              ))}
              <button type="button" className="companion-add-question" onClick={() => addQuestion(section.id)}>＋ Add question</button>
            </article>
          ))}
        </div>

        <div className="companion-editor-card companion-risk-editor">
          <label className="companion-label">Risk and discipline reminders <span>Optional · one rule per line</span><textarea value={riskRulesText} onChange={(event) => setRiskRulesText(event.target.value)} rows={4} placeholder={"e.g. Maximum 3 trades per session\nStop after 2 consecutive losses\nDo not trade during high-impact news"} /></label>
          <p>These are reminders from your own rules. EDGE does not calculate live risk or verify market conditions in this release.</p>
        </div>
        <div className="companion-editor-actions"><button type="button" className="companion-outline-button" onClick={() => setView("list")}>Cancel</button><button type="button" className="companion-primary-button" disabled={busy} onClick={() => void saveCompanion()}>{busy ? "Saving…" : editing ? "Save changes" : "Save Companion"}</button></div>
      </section>
    );
  }

  if (view === "session" && activeSession) {
    const snapshot = activeSession.companion_snapshot;
    const sectionsForSession = snapshot.definition?.sections || [];
    return (
      <section className="companion-page companion-session-page">
        <div className="companion-session-top"><button className="companion-back" type="button" onClick={() => setView("list")}>← Companion workspace</button><span className="companion-active-pill"><i /> Active session</span></div>
        <div className="companion-heading"><div><span className="section-kicker">YOUR LIVE COMPANION</span><h1>{snapshot.name}</h1><p>Started {formatDate(activeSession.started_at)} · Companion version {activeSession.companion_version}{activeSession.plan_snapshot ? ` · ${activeSession.plan_snapshot.name} v${activeSession.plan_version}` : " · Independent Companion"}</p></div></div>
        {planChanged && <div className="companion-message is-warning"><strong>Linked plan changed.</strong> This session is safely using its original confirmed plan version. Review the updated plan before your next session.</div>}
        {error && <div className="companion-message is-error" role="alert">{error}</div>}
        <div className="companion-session-summary">
          <div><span>REQUIRED RULES CONFIRMED</span><strong>{requiredYes}/{requiredQuestions.length}</strong></div>
          <div><span>QUESTIONS ANSWERED</span><strong>{answeredCount}/{currentQuestions.length}</strong></div>
          <div><span>CHECKLIST STATUS</span><strong className={allRequiredYes ? "is-ready" : "is-waiting"}>{allRequiredYes ? "All required yes" : "Not ready"}</strong></div>
        </div>
        {requiredQuestions.length > 0 && !allRequiredYes && <div className="companion-message is-warning"><strong>Some required conditions are not confirmed.</strong> Keep waiting, or record an override decision if you choose to proceed outside your rules. EDGE cannot block orders in TradingView or MT5.</div>}
        {activeSession.plan_snapshot && <div className="companion-linked-plan"><span className="section-kicker">CONFIRMED PLAN SNAPSHOT</span><strong>{activeSession.plan_snapshot.name} · Version {activeSession.plan_version}</strong><small>This session will not silently change if you edit your plan.</small></div>}
        {sectionsForSession.map((section) => (
          <article className="companion-session-section" key={section.id}>
            <h2>{section.title}</h2>
            {section.questions.map((question) => (
              <div className="companion-session-question" key={question.id}>
                <div className="companion-session-question-copy"><strong>{question.prompt}</strong>{question.required && <small>Required</small>}</div>
                <div className="companion-answer-options" role="group" aria-label={question.prompt}>
                  {(["yes", "no", "not_yet"] as const).map((choice) => <button key={choice} type="button" className={answers[question.id]?.answer === choice ? `selected ${choice}` : ""} aria-pressed={answers[question.id]?.answer === choice} disabled={busy} onClick={() => void recordAnswer(question, choice)}>{choice === "yes" ? "Yes" : choice === "no" ? "No" : "Not yet"}</button>)}
                </div>
                {answers[question.id] && <small className="companion-answer-time">Recorded {formatDate(answers[question.id].answered_at)}</small>}
              </div>
            ))}
          </article>
        ))}
        {requiredQuestions.length > 0 && !allRequiredYes && <div className="companion-override-card">
          <label className="companion-label">Record a rule override <span>Optional · explain your decision</span>
            <textarea rows={2} value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} maxLength={1000} placeholder="Why are you choosing to proceed without all required conditions?" />
          </label>
          <button type="button" className="companion-outline-button" disabled={busy} onClick={() => void recordOverride()}>Record override decision</button>
        </div>}
        {events.length > 0 && <div className="companion-risk-list"><span className="section-kicker">SESSION DECISIONS</span>{events.map((event) => <p key={event.id}><span>!</span><span><strong>Rule override:</strong> {event.message}<small> · {formatDate(event.created_at)}</small></span></p>)}</div>}
        {(snapshot.definition?.risk_rules || []).length > 0 && (
          <div className="companion-risk-list"><span className="section-kicker">YOUR RISK & DISCIPLINE REMINDERS</span>{snapshot.definition.risk_rules?.map((rule, index) => <p key={index}><span>◇</span>{rule}</p>)}</div>
        )}
        <div className="companion-session-actions">
          <FloatingCompanion progress={`${answeredCount}/${currentQuestions.length}`}>
            <div className="companion-pip-card">
              <div className="companion-pip-heading"><span className="companion-active-pill"><i /> Active</span><strong>{snapshot.name}</strong><small>{answeredCount}/{currentQuestions.length} questions answered</small></div>
              {sectionsForSession.map((section) => <div className="companion-pip-section" key={section.id}><strong>{section.title}</strong>{section.questions.map((question) => <div className="companion-pip-question" key={question.id}><span>{question.prompt}</span><div>{(["yes", "no", "not_yet"] as const).map((choice) => <button key={choice} type="button" className={answers[question.id]?.answer === choice ? "selected" : ""} onClick={() => void recordAnswer(question, choice)}>{choice === "yes" ? "Yes" : choice === "no" ? "No" : "Wait"}</button>)}</div></div>)}</div>)}
            </div>
          </FloatingCompanion>
          <button type="button" className="companion-primary-button" disabled={busy} onClick={() => void finishSession("completed")}>Complete session</button>
          <button type="button" className="companion-outline-button" disabled={busy} onClick={() => void finishSession("cancelled")}>Cancel session</button>
        </div>
        <p className="companion-disclaimer">Your answers are self-reported. EDGE does not visually detect MSS, liquidity sweeps, FVGs or other chart conditions.</p>
      </section>
    );
  }

  if (view === "history") {
    return (
      <section className="companion-page">
        <button className="companion-back" type="button" onClick={() => { setSelectedHistory(null); setView("list"); }}>← Back to Companions</button>
        <div className="companion-heading"><div><span className="section-kicker">YOUR RECORD</span><h1>Companion session history</h1><p>Past answers remain attached to the exact Companion and plan versions used during each session.</p></div></div>
        {selectedHistory ? (
          <div className="companion-history-detail">
            <button className="companion-back" type="button" onClick={() => setSelectedHistory(null)}>← All sessions</button>
            <h2>{selectedHistory.companion_snapshot.name}</h2>
            <p>{formatDate(selectedHistory.started_at)} · Companion v{selectedHistory.companion_version}{selectedHistory.plan_snapshot ? ` · ${selectedHistory.plan_snapshot.name} v${selectedHistory.plan_version}` : ""}</p>
            {historyAnswers.length ? historyAnswers.map((answer) => <div className="companion-history-answer" key={answer.id || answer.question_id}><span>{answer.question_text}</span><strong className={answer.answer}>{answer.answer === "yes" ? "Yes" : answer.answer === "no" ? "No" : "Not yet"}</strong><small>{formatDate(answer.answered_at)}</small></div>) : <p>No checklist answers were recorded in this session.</p>}
            {historyEvents.length > 0 && <div className="companion-risk-list"><span className="section-kicker">RECORDED OVERRIDES</span>{historyEvents.map((event) => <p key={event.id}><span>!</span><span>{event.message}<small> · {formatDate(event.created_at)}</small></span></p>)}</div>}
          </div>
        ) : (
          <div className="companion-history-list">
            {history.length ? history.map((session) => <button type="button" key={session.id} className="companion-history-row" onClick={() => void inspectHistorySession(session)}><span><strong>{session.companion_snapshot.name}</strong><small>{formatDate(session.started_at)} · Companion v{session.companion_version}</small></span><span className={`companion-history-status ${session.status}`}>{session.status}</span><span>View →</span></button>) : <div className="companion-empty"><strong>No sessions yet.</strong><p>Completed and cancelled Companion sessions will appear here.</p></div>}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="companion-page">
      <div className="companion-heading companion-main-heading">
        <div><span className="section-kicker">YOUR TRADING DISCIPLINE</span><h1>Companion</h1><p>Create personal trading companions, check your own rules while analysing charts and keep a record of every session.</p></div>
        <button type="button" className="companion-primary-button" onClick={resetEditor}>＋ Create Companion</button>
      </div>
      {error && <div className="companion-message is-error" role="alert">{error}</div>}
      {notice && <div className="companion-message" role="status">{notice}</div>}
      {activeSession && <div className="companion-resume-card"><div><span className="companion-active-pill"><i /> Session active on this device</span><strong>{activeSession.companion_snapshot.name}</strong><small>Started {formatDate(activeSession.started_at)}</small></div><button type="button" className="companion-primary-button" onClick={() => setView("session")}>Resume session</button></div>}
      <div className="companion-library-heading"><div><span className="section-kicker">YOUR PERSONAL LIBRARY</span><h2>Saved Companions</h2></div><button type="button" className="companion-outline-button" onClick={() => void openHistory()}>Session history</button></div>
      {companions.length ? (
        <div className="companion-library-grid">
          {companions.map((companion) => {
            const linkedPlan = plans.find((plan) => plan.id === companion.linked_plan_id);
            const questionCount = questionList(companion.definition).length;
            return <article className="companion-library-card" key={companion.id}>
              <div className="companion-card-top"><span className={companion.status === "active" ? "companion-status active" : "companion-status"}>{companion.status}</span><span>VERSION {companion.version}</span></div>
              <h3>{companion.name}</h3><p>{companion.description || "Your personal trading checklist."}</p>
              <div className="companion-card-meta"><span>{questionCount} questions</span><span>{companion.source_mode === "plan" ? linkedPlan?.name || "Linked plan" : "Independent"}</span></div>
              <div className="companion-card-actions">
                <button type="button" className="companion-primary-button" disabled={busy || Boolean(activeSession) || companion.status !== "active" || (companion.source_mode === "plan" && (!linkedPlan || linkedPlan.status !== "active" || linkedPlan.interpretation_status !== "confirmed"))} onClick={() => void startSession(companion)}>{activeSession ? "Another session active" : "Activate"}</button>
                <button type="button" className="companion-outline-button" onClick={() => editCompanion(companion)}>Edit</button>
                <button type="button" className="companion-outline-button" onClick={() => duplicateCompanion(companion)}>Duplicate</button>
                <button type="button" className="companion-icon-button" disabled={busy} onClick={() => void changeStatus(companion, companion.status === "active" ? "archived" : "active")} aria-label={companion.status === "active" ? "Archive Companion" : "Restore Companion"}>{companion.status === "active" ? "Archive" : "Restore"}</button>
                <button type="button" className="companion-delete-button" disabled={busy} onClick={() => void deleteCompanion(companion)}>Delete permanently</button>
              </div>
            </article>;
          })}
        </div>
      ) : (
        <div className="companion-empty"><span className="companion-empty-icon">✦</span><strong>Your Companion library starts here.</strong><p>Create your first Companion from a confirmed trading plan or build one independently with your own checklist questions.</p><button type="button" className="companion-primary-button" onClick={resetEditor}>Create your first Companion</button></div>
      )}
      <div className="companion-principle"><strong>Your rules. Your answers. Your responsibility.</strong><p>EDGE records what you confirm. It does not automatically interpret chart patterns or make trading decisions for you.</p></div>
    </section>
  );
}
