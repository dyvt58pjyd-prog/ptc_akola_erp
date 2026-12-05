"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Eye, EyeOff, LogIn, ShieldCheck } from "lucide-react";
import { signIn } from "@/app/actions/auth";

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
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await signIn(formData);
      if (result && "error" in result) {
        setError(result.error);
        if (result.requireChallenge && result.challenge) setChallenge(result.challenge);
        return;
      }
      setChallenge(null);
      router.replace(result?.redirectTo ?? "/dashboard");
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit}>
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

      <div className="field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem", marginBottom: "0.6rem" }}>
        <input id="remember" name="remember" type="checkbox" value="on" defaultChecked={false} />
        <label htmlFor="remember" style={{ margin: 0, fontWeight: 500, fontSize: "0.82rem" }}>
          {rememberMeLabel}
        </label>
      </div>

      <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={pending}>
        <LogIn size={16} /> {pending ? signingInLabel : signInLabel}
      </button>
    </form>
  );
}
