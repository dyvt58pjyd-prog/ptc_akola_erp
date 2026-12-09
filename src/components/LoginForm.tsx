"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Eye, EyeOff, KeyRound, LogIn, ShieldCheck } from "lucide-react";
import { signIn, verifySignInTotp } from "@/app/actions/auth";

type Challenge = { question: string; token: string };

export default function LoginForm({
  usernameLabel,
  usernamePlaceholder,
  passwordLabel,
  signInLabel,
  signingInLabel,
  challengeLabel,
  answerLabel,
  showPasswordLabel = "Show password",
  hidePasswordLabel = "Hide password",
  capsLockLabel = "Caps Lock is on.",
  rememberMeLabel = "Remember me for 30 days",
  totpLabel = "Authenticator code",
  totpHint = "Enter the 6-digit code from your authenticator app.",
  forgotLabel = "Forgot password?",
}: {
  usernameLabel: string;
  usernamePlaceholder: string;
  passwordLabel: string;
  signInLabel: string;
  signingInLabel: string;
  challengeLabel: string;
  answerLabel: string;
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
  capsLockLabel?: string;
  rememberMeLabel?: string;
  totpLabel?: string;
  totpHint?: string;
  forgotLabel?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  // Set once the password has been accepted and the account expects a code.
  const [ticket, setTicket] = useState<string | null>(null);

  // A short hand-off: the card turns away before the portal appears. Readers
  // who asked for reduced motion go straight through, with no pause.
  const finish = (redirectTo: string) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      router.replace(redirectTo);
      router.refresh();
      return;
    }
    document.querySelector(".login-scene")?.classList.add("is-leaving");
    window.setTimeout(() => {
      router.replace(redirectTo);
      router.refresh();
    }, 430);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await signIn(formData);
      if (result && "requiresTotp" in result) {
        setTicket(result.ticket);
        return;
      }
      if (result && "error" in result) {
        setError(result.error);
        if (result.requireChallenge && result.challenge) setChallenge(result.challenge);
        return;
      }
      setChallenge(null);
      finish(result?.redirectTo ?? "/dashboard");
    });
  };

  const handleTotp = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    formData.set("ticket", ticket ?? "");

    startTransition(async () => {
      const result = await verifySignInTotp(formData);
      if ("error" in result) {
        setError(result.error);
        if (!result.ticket) setTicket(null);
        return;
      }
      finish(result.redirectTo);
    });
  };

  if (ticket !== null) {
    return (
      <form onSubmit={handleTotp}>
        {/* The key changes the face, so the flip replays on the switch. */}
        <div className="card-step" key="code">
        {error && (
          <div className="alert alert-error">
            <AlertTriangle size={16} /> {error}
          </div>
        )}
        <div className="alert alert-info">
          <ShieldCheck size={15} /> {totpHint}
        </div>
        <div className="field">
          <label htmlFor="code">
            {totpLabel} <span className="req">*</span>
          </label>
          <input
            id="code"
            name="code"
            className="input"
            required
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            style={{ letterSpacing: "0.35em", fontSize: "1.2rem", fontWeight: 700 }}
          />
        </div>
        <button type="submit" className="btn btn-primary btn-block btn-lg" data-magnetic disabled={pending}>
          <KeyRound size={16} /> {pending ? "Checking…" : "Verify and sign in"}
        </button>
        <p className="tiny muted" style={{ marginTop: "0.6rem", textAlign: "center" }}>
          Wrong account?{" "}
          <button
            type="button"
            onClick={() => {
              setTicket(null);
              setError(null);
            }}
            style={{ background: "none", border: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", font: "inherit" }}
          >
            Start again
          </button>
        </p>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="card-step" key="password">
      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      <div className="field">
        <label htmlFor="username">
          {usernameLabel} <span className="req">*</span>
        </label>
        <input
          id="username"
          name="username"
          className="input"
          required
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={usernamePlaceholder}
        />
      </div>

      <div className="field">
        <label htmlFor="password">
          {passwordLabel} <span className="req">*</span>
        </label>
        <div className="password-field">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            className="input"
            required
            autoComplete="current-password"
            placeholder="••••••••"
            onKeyUp={(event) => setCapsLock(event.getModifierState?.("CapsLock") ?? false)}
            onKeyDown={(event) => setCapsLock(event.getModifierState?.("CapsLock") ?? false)}
          />
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? hidePasswordLabel : showPasswordLabel}
            aria-pressed={showPassword}
            title={showPassword ? hidePasswordLabel : showPasswordLabel}
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        {capsLock && <p className="caps-hint">{capsLockLabel}</p>}
      </div>

      {challenge && (
        <div className="challenge-box">
          <strong className="challenge-title">
            <ShieldCheck size={14} /> {challengeLabel}
          </strong>
          <p className="challenge-question">{challenge.question}</p>
          <label htmlFor="challengeAnswer" className="sr-only">
            {answerLabel}
          </label>
          <input
            id="challengeAnswer"
            name="challengeAnswer"
            className="input"
            required
            inputMode="numeric"
            autoComplete="off"
            aria-label={answerLabel}
            placeholder={answerLabel}
          />
          <input type="hidden" name="challengeToken" value={challenge.token} />
        </div>
      )}

      <div className="login-options">
        <label htmlFor="remember" className="login-check">
          <input id="remember" name="remember" type="checkbox" value="on" />
          <span>{rememberMeLabel}</span>
        </label>
        <a href="/forgot-password" className="login-forgot">
          {forgotLabel}
        </a>
      </div>

      <button type="submit" className="btn btn-primary btn-block btn-lg" data-magnetic disabled={pending}>
        <LogIn size={16} /> {pending ? signingInLabel : signInLabel}
      </button>
      </div>
    </form>
  );
}
