import { useState, type FormEvent, type ReactNode } from "react";

type Answers = Record<string, string>;

const explainers: Record<string, string> = {
  account: "Choose the account this trade belongs to. Each account will keep its own currency and performance records.",
  market: "Select the market the instrument belongs to. EDGE is designed to support different markets and trading styles.",
  instrument: "Enter the exact symbol or asset, for example EURUSD, BTCUSDT, AAPL or NAS100.",
  timeframe: "Record the chart timeframe you used to make the decision, not necessarily the timeframe you held the trade.",
  bias: "Your directional expectation before entry. Record what you genuinely believed at the time, not what the chart showed afterwards.",
  structure: "Describe the market condition you observed. Different trading methods can use different ways to describe structure.",
  confirmation: "What specific evidence gave you permission to enter? This helps reveal which confirmations work best in your records.",
  entryReason: "Write the actual reason you entered. Be precise enough that you can review the decision later.",
  invalidation: "What would prove your trade idea wrong? This is useful even if you did not use a traditional stop loss.",
  risk: "Record the amount or percentage you planned to lose if the idea failed. Planned risk and actual result are different.",
  stop: "The stop price or invalidation price at entry. Leave blank if the trade had no stop and explain why in the notes.",
  target: "Your planned target at the time of entry. You can record more than one target in the management notes.",
  execution: "Assess how well you followed your intended entry and order process, independently of whether the trade won.",
  partials: "Record each partial close in order: quantity or percentage, close price, and time. This will later support accurate realised P/L.",
  psychology: "Record what you felt and thought during the trade. Honest notes help identify emotional patterns over many trades.",
  mistake: "A mistake is a process or decision error, not simply a losing result. A well-executed losing trade is not automatically a mistake.",
  lesson: "Write one practical lesson you can apply. Avoid judging yourself; focus on a specific behaviour or decision."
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
  execution: ["Followed plan exactly", "Minor deviation", "Major deviation", "Entered impulsively", "Not sure"],
  emotion: ["Calm", "Confident", "Patient", "Fearful", "Greedy", "Anxious", "Frustrated", "FOMO", "Revenge trading", "Overconfident", "Other"],
  yesNo: ["Yes", "No", "Not sure"],
  mistakeType: ["Entered too early", "Entered too late", "Chased price / FOMO", "Moved stop loss", "Removed stop loss", "Risked too much", "Exited too early", "Held too long", "Ignored my plan", "Revenge traded", "Overtraded", "Poor analysis", "Execution / platform error", "Other"]
};

function AddTradeJournal({ onBack }: { onBack: () => void }) {
  const [answers, setAnswers] = useState<Answers>({ status: "Open" });
  const [showPreview, setShowPreview] = useState(false);
  const [activeSection, setActiveSection] = useState("basics");
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [screenshots, setScreenshots] = useState<Record<string, { name: string; preview: string }>>({});

  const set = (key: string, value: string) => {
    setAnswers((current) => ({ ...current, [key]: value }));
    setShowPreview(false);
  };
  const value = (key: string) => answers[key] || "";
  const field = (key: string, label: string, explanation?: string, placeholder = ""): ReactNode => (
    <label className="trade-field" key={key}>
      <span>{label}</span>
      {explanation && <small>{explanation}</small>}
      <input value={value(key)} onChange={(event) => set(key, event.target.value)} placeholder={placeholder} />
    </label>
  );
  const select = (key: string, label: string, options: string[], explanation?: string): ReactNode => (
    <div className="trade-field trade-custom-select" key={key}>
      <span>{label}</span>
      {explanation && <small>{explanation}</small>}
      <button type="button" className={openDropdown === key ? "trade-select-trigger is-open" : "trade-select-trigger"} aria-expanded={openDropdown === key} onClick={() => setOpenDropdown((current) => current === key ? null : key)}>
        <span className={value(key) ? "has-value" : ""}>{value(key) || "Choose an answer"}</span><i>⌄</i>
      </button>
      {openDropdown === key && <div className="trade-select-options" role="listbox">
        {options.map((option) => <button type="button" role="option" aria-selected={value(key) === option} key={option} onClick={() => { set(key, option); setOpenDropdown(null); }}>{option}{value(key) === option && <b>✓</b>}</button>)}
      </div>}
    </div>
  );
  const area = (key: string, label: string, explanation?: string, placeholder = ""): ReactNode => (
    <label className="trade-field trade-field-wide" key={key}>
      <span>{label}</span>
      {explanation && <small>{explanation}</small>}
      <textarea rows={3} value={value(key)} onChange={(event) => set(key, event.target.value)} placeholder={placeholder} />
    </label>
  );
  const screenshot = (key: string, label: string, explanation: string): ReactNode => (
    <label className="trade-field trade-field-wide trade-upload-field" key={key}>
      <span>{label} <em>Optional</em></span>
      <small>{explanation}</small>
      <input type="file" accept="image/*" onChange={(event) => {
        const file = event.target.files?.[0];
        if (!file) {
          setScreenshots((current) => {
            const next = { ...current };
            delete next[key];
            return next;
          });
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            setScreenshots((current) => ({ ...current, [key]: { name: file.name, preview: reader.result as string } }));
          }
        };
        reader.readAsDataURL(file);
      }} />
      {screenshots[key] && (
        <div className="trade-screenshot-preview">
          <img src={screenshots[key].preview} alt={`${label} preview`} />
          <div><strong>Screenshot selected</strong><small>{screenshots[key].name}</small></div>
          <button type="button" onClick={() => setScreenshots((current) => {
            const next = { ...current };
            delete next[key];
            return next;
          })}>Remove</button>
        </div>
      )}
    </label>
  );
  const section = (id: string, number: string, title: string, description: string, children: ReactNode) => (
    <section className="trade-form-section" id={id} key={id}>
      <div className="trade-form-section-heading"><span>{number}</span><div><h2>{title}</h2><p>{description}</p></div></div>
      <div className="trade-form-grid">{children}</div>
    </section>
  );
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setShowPreview(true);
  };
  const isClosed = value("status") === "Closed";

  return (
    <section className="add-trade-page">
      <button className="journal-back-link" type="button" onClick={onBack}>← Back to Trading Journal</button>
      <div className="add-trade-heading">
        <span className="section-kicker">YEMZY EDGE / TRADING JOURNAL / NEW ENTRY</span>
        <h1>Record your trade.</h1>
        <p>Take your time. Record what you knew and decided at the time. You can return to review a closed trade separately.</p>
        <div className="add-trade-honesty"><strong>One trade. One honest record.</strong><span>Notes and screenshots are optional. You can review the form without writing any notes. This frontend preview does not save to an account yet; secure saving will be connected after the questions are finalized.</span></div>
      </div>
      <nav className="trade-section-nav" aria-label="Trade journal sections">
        {[["basics","Trade"],["context","Analysis"],["risk","Risk & execution"],["result","Outcome"],["mindset","Psychology"],["learning","Mistakes & lessons"]].map(([id,label]) => (
          <button type="button" key={id} className={activeSection === id ? "active" : ""} onClick={() => { setActiveSection(id); document.getElementById("trade-section-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{label}</button>
        ))}
      </nav>
      <form className="add-trade-form" onSubmit={onSubmit}>
        {section("trade-section-basics","01","Trade details","Identify the account, instrument and basic trade information.",
          <>{field("account","Trading account",explainers.account,"e.g. Exness Live USD, Binance USDT, Demo account")}{select("market","Market",choiceSets.market,explainers.market)}{field("instrument","Instrument / symbol",explainers.instrument,"e.g. EURUSD, BTCUSDT, NAS100")}{select("direction","Direction",choiceSets.direction)}{select("status","Trade status",choiceSets.status)}{field("openedAt","Entry date and time","Use the date and time you actually entered the trade.","YYYY-MM-DD HH:MM")}{select("timeframe","Analysis timeframe",choiceSets.timeframe,explainers.timeframe)}{select("session","Trading session",choiceSets.session)}</>
        )}
        {section("trade-section-context","02","Your analysis & trade idea","Capture the reasoning behind the decision before hindsight changes your memory.",
          <>{select("bias","Directional bias",choiceSets.bias,explainers.bias)}{select("structure","Market structure",choiceSets.structure,explainers.structure)}{select("liquidity","Liquidity / key area",choiceSets.liquidity)}{select("confirmation","Entry confirmation",choiceSets.confirmation,explainers.confirmation)}{area("entryReason","Why did you take this trade? (optional)",explainers.entryReason,"Write a short note if you want. You can leave this blank.")}{area("invalidation","What would invalidate your idea? (optional)",explainers.invalidation,"Optional note — leave blank if you prefer.")}{area("contextNotes","Additional market context (optional)","Anything happening around the market that may have influenced the trade: important news, economic events, strong market movements, related assets moving together, or unusual volatility. If none applies, leave it blank.")}</>
        )}
        {section("trade-section-risk","03","Risk, entry & execution","Record the plan and what actually happened. These are not always the same.",
          <>{field("entryPrice","Average entry price","Record the average fill price if there were multiple entries.")}{field("stopPrice","Stop loss / invalidation price",explainers.stop)}{field("targetPrice","Initial target price",explainers.target)}{field("positionSize","Position size / quantity","Include the unit where needed, such as lots, shares or contracts.")}{field("plannedRisk","Planned risk amount","Enter the amount in the trading account currency.")}{field("plannedRiskPercent","Planned risk (%)","Percentage of account equity you intended to risk.")}{field("plannedRR","Planned risk-to-reward","For example 1:2 or 1:3. Record your plan, not the final result.")}{select("orderType","Order type",choiceSets.orderType)}{select("execution","How well did you execute your plan?",choiceSets.execution,explainers.execution)}{area("management","Trade management & partial closes (optional)",explainers.partials,"If you made partial closes or changed your stop/target, you can note the details here. Leave blank if not applicable.")}{field("fees","Fees / commission / funding","Record the total if known, with currency.")}</>
        )}
        {section("trade-section-result","04","Trade outcome","Open trades are not classified as wins or losses. Complete exit details when the trade is closed.",
          <>{field("exitPrice","Average exit price","If there were multiple exits, record the weighted average or explain them in management notes.")}{field("closedAt","Exit date and time","When the trade was fully closed.","YYYY-MM-DD HH:MM")}{field("grossResult","Gross profit / loss","Before fees and funding. Include a minus sign for a loss.")}{field("netResult","Net realised profit / loss","After fees, commission and funding. This is the figure EDGE will use for outcome analysis.")}{field("resultCurrency","Result currency","Use the trading account currency, e.g. USD or USDT.")}{area("exitReason","Why did you close or reduce the trade? (optional)","You may record why you closed, reduced or manually exited. Leave blank if you do not want to write a note.")}{area("outcomeNotes","Extra outcome notes (optional)","Add anything else only if useful, such as slippage or unusual conditions.")}</>
        )}
        {!isClosed && <div className="trade-open-note"><strong>This trade is marked Open.</strong><span>Exit and realised-result fields are optional for now. Return to this entry after closing it to complete the outcome and review.</span></div>}
        {section("trade-section-mindset","05","Psychology & discipline","Notice your emotional state without judging yourself. Repeated patterns can reveal weaknesses.",
          <>{select("emotionBefore","How did you feel before entry?",choiceSets.emotion,explainers.psychology)}{select("emotionDuring","How did you feel during the trade?",choiceSets.emotion,explainers.psychology)}{select("emotionAfter","How did you feel after closing / reviewing?",choiceSets.emotion)}{select("followedPlan","Did you follow your trading plan?",choiceSets.yesNo)}{area("disciplineNotes","Extra psychology notes (optional)","Only add more detail if you want to. Your selected answers are useful on their own.")}</>
        )}
        {section("trade-section-learning","06","Mistakes, lessons & evidence","A loss is not automatically a mistake, and a win is not proof that every decision was good.",
          <>{select("madeMistake","Do you believe you made a mistake?",choiceSets.yesNo,explainers.mistake)}{value("madeMistake") === "Yes" && <>{select("mistakeType","What kind of mistake?",choiceSets.mistakeType)}{area("mistakeDetails","Describe the mistake (optional)","A short explanation can help, but you may leave this blank.")}</>}{area("whatWentWell","What did you do well? (optional)","Optional reflection — no written note is required.")}{area("lesson","What did this trade teach you? (optional)",explainers.lesson,"Optional: add a lesson if one stands out.")}{area("nextTime","What will you do differently next time? (optional)","Optional: write an improvement if you have one.")}{screenshot("higher","Higher-timeframe screenshot (optional)","For the bigger picture, such as 4H, daily or weekly chart.")}{screenshot("middle","Middle-timeframe screenshot (optional)","For your setup and structure, such as 1H or 15m chart.")}{screenshot("lower","Lower-timeframe screenshot (optional)","For your entry and execution, such as 5m or 1m chart.")}</>
        )}
        <div className="trade-form-actions"><button type="button" className="trade-secondary-button" onClick={onBack}>Exit form</button><button type="submit" className="journal-primary-button">Review my answers</button></div>
      </form>
      {showPreview && <div className="trade-preview-panel" role="status"><strong>Answer review ready — nothing has been saved.</strong><p>{Object.values(answers).filter((item) => item.trim()).length} text or selection answers entered and {Object.keys(screenshots).length} screenshot(s) selected. {isClosed ? "This is marked as a closed trade; verify the net realised result and currency before backend integration." : "This trade is still open; its final win/loss outcome will be determined after it is closed and the realised result is recorded."}</p><button type="button" className="trade-secondary-button" onClick={() => setShowPreview(false)}>Continue editing</button></div>}
    </section>
  );
}

export default AddTradeJournal;
