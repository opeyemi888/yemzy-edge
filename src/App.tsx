import { useState, type FormEvent } from "react";
import { supabase } from "./lib/supabase";

type AuthMode = "login" | "signup" | "recovery";

function EdgeMark() {
  return (
    <svg className="edge-mark" viewBox="0 0 52 52" role="img" aria-label="YEMZY EDGE mark">
      <path className="mark-track" d="M8 39V13L26 4L44 13V39L26 48L8 39Z" />
      <path className="mark-route" d="M15 34V18L26 12L37 18V31L26 37H18" />
      <path className="mark-spark" d="M19 26H33" />
    </svg>
  );
}

function Brand() {
  return (
    <a className="brand" href="#" aria-label="YEMZY EDGE home">
      <EdgeMark />
      <span className="brand-word">
        <span className="brand-yemzy">YEMZY</span>
        <span className="brand-edge">EDGE</span>
      </span>
    </a>
  );
}

export default function App() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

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
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: redirectUrl,
        });
        if (error) throw error;
        setNotice("If an account exists for that email, a password recovery link has been sent.");
        return;
      }

      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: redirectUrl,
          },
        });
        if (error) throw error;
        setNotice(
          data.session
            ? "Your EDGE account has been created and you're signed in. Onboarding is the next step."
            : "Your account has been created. Check your email for the confirmation link."
        );
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      setNotice("You're signed in successfully. Your EDGE onboarding is the next step.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
      setNotice(message);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="page-shell">
      <section className="brand-panel">
        <div className="brand-panel-top">
          <Brand />
          <span className="platform-label">TRADING INTELLIGENCE</span>
        </div>

        <div className="brand-message">
          <div className="eyebrow"><span className="eyebrow-line" /> CLARITY. CONTROL. CONSISTENCY.</div>
          <h1>Trade with<br /><span>intention.</span></h1>
          <p>Build your plan. Respect your rules. Understand the decisions behind every trade.</p>
        </div>

        <div className="panel-bottom">
          <div className="orbit-art" aria-hidden="true">
            <span className="orbit orbit-one" />
            <span className="orbit orbit-two" />
            <span className="orbit-core" />
            <span className="orbit-dot dot-one" />
            <span className="orbit-dot dot-two" />
          </div>
          <div className="panel-caption">
            <span className="caption-index">01 / YOUR EDGE</span>
            <span>Discipline is a decision.</span>
          </div>
          <span className="copyright">© {new Date().getFullYear()} YEMZY TECHNOLOGY</span>
        </div>
      </section>

      <section className="auth-panel">
        <header className="mobile-brand"><Brand /></header>
        <div className="auth-content">
          <div className="auth-heading">
            <span className="auth-kicker">{isSignup ? "START WITH A PLAN" : isRecovery ? "ACCOUNT RECOVERY" : "WELCOME BACK"}</span>
            <h2>{isSignup ? "Create your account" : isRecovery ? "Reset your password." : "Good to have you back."}</h2>
            <p>
              {isSignup
                ? "Set up your EDGE profile and take control of your trading process."
                : isRecovery
                  ? "Enter your account email and we'll send you a secure recovery link."
                  : "Sign in to continue building a more disciplined trading process."}
            </p>
          </div>

          {!isRecovery && (
            <div className="auth-switch" role="tablist" aria-label="Account access">
              <button type="button" role="tab" aria-selected={!isSignup} className={!isSignup ? "active" : ""} onClick={() => switchMode("login")}>Log in</button>
              <button type="button" role="tab" aria-selected={isSignup} className={isSignup ? "active" : ""} onClick={() => switchMode("signup")}>Get started</button>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            {isSignup && (
              <label className="field">
                <span>Full name</span>
                <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your full name" required />
              </label>
            )}

            <label className="field">
              <span>Email address</span>
              <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required />
            </label>

            {!isRecovery && (
              <label className="field">
                <span>Password</span>
                <div className="password-wrap">
                  <input type={showPassword ? "text" : "password"} autoComplete={isSignup ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" minLength={8} required />
                  <button className="show-password" type="button" onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? "Hide" : "Show"}</button>
                </div>
              </label>
            )}

            {isSignup && (
              <label className="field">
                <span>Confirm password</span>
                <input type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter your password again" minLength={8} required />
              </label>
            )}

            {notice && <div className="notice" role="status">{notice}</div>}

            <button className="submit-button" type="submit" disabled={isLoading}>
              <span>
                {isLoading
                  ? "Please wait..."
                  : isSignup
                    ? "Create account"
                    : isRecovery
                      ? "Send recovery link"
                      : "Log in to EDGE"}
              </span>
              <span className="button-arrow" aria-hidden="true">↗</span>
            </button>
          </form>

          {!isSignup && !isRecovery && (
            <button className="forgot-link" type="button" onClick={() => switchMode("recovery")}>Forgot password?</button>
          )}
          {isRecovery && (
            <button className="forgot-link" type="button" onClick={() => switchMode("login")}>Back to log in</button>
          )}

          <div className="secure-note">
            <span className="secure-icon" aria-hidden="true">◇</span>
            <span>Your trading journey. Your data. Your control.</span>
          </div>
          <p className="demo-note">Connected to YEMZY EDGE secure authentication.</p>
        </div>
        <footer className="auth-footer">
          <span>Built for deliberate traders.</span>
          <span>YEMZY EDGE <i>•</i> V 0.1</span>
        </footer>
      </section>
    </main>
  );
}
