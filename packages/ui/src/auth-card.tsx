"use client";

import { useState, type FormEvent } from "react";
import { AsaButton } from "./button";
import { AsaInput } from "./input";

export interface AuthCardCopy {
  title: string;
  subtitle: string;
  identifier: string;
  password: string;
  submit: string;
  signup: string;
  displayName: string;
  email: string;
  username: string;
  needAccount: string;
  haveAccount: string;
}

export function AsaAuthCard({
  copy,
  busy,
  error,
  onLogin,
  onSignup,
}: {
  copy: AuthCardCopy;
  busy?: boolean;
  error?: string | null;
  onLogin: (identifier: string, password: string) => Promise<void> | void;
  onSignup?: (input: {
    username: string;
    email: string;
    password: string;
    displayName: string;
  }) => Promise<void> | void;
}) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (mode === "signup" && onSignup) {
      await onSignup({ username, email, password, displayName });
      return;
    }
    await onLogin(identifier, password);
  }

  return (
    <div className="asa-app" dir="rtl" lang="fa" style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <form onSubmit={(e) => void submit(e)} className="asa-card">
        <h1 style={{ textAlign: "center", fontSize: 24, fontWeight: 900, margin: 0 }}>{copy.title}</h1>
        <p className="asa-muted" style={{ textAlign: "center", fontSize: 14, marginTop: 4 }}>{copy.subtitle}</p>
        <div style={{ marginTop: 20, display: "grid", gap: 12 }}>
          {mode === "signup" ? (
            <>
              <AsaInput
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={copy.displayName}
                autoComplete="name"
              />
              <AsaInput
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={copy.username}
                autoComplete="username"
                dir="ltr"
              />
              <AsaInput
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={copy.email}
                autoComplete="email"
                dir="ltr"
              />
            </>
          ) : (
            <AsaInput
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={copy.identifier}
              autoComplete="username"
              dir="ltr"
            />
          )}
          <AsaInput
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={copy.password}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            dir="ltr"
          />
          {error ? <p style={{ color: "var(--asa-danger)", fontSize: 14 }}>{error}</p> : null}
          <AsaButton type="submit" disabled={busy}>
            {mode === "signup" ? copy.signup : copy.submit}
          </AsaButton>
          {onSignup ? (
            <button
              type="button"
              className="asa-link"
              onClick={() => setMode(mode === "login" ? "signup" : "login")}
            >
              {mode === "login" ? copy.needAccount : copy.haveAccount}
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
