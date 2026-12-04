"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { apiFetch, ClientApiError, saveAdminToken, type CachedAdminIdentity } from "@/lib/client";

export type AdminLoginResult = { admin: CachedAdminIdentity; token: string; sessionVersion?: number };

export function AdminLoginForm({ onAuthenticated, onInteraction, onResetSignIn }: {
  onAuthenticated: (result: AdminLoginResult) => void;
  onInteraction: () => void;
  onResetSignIn: () => Promise<boolean>;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [canReset, setCanReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [stage, setStage] = useState<"idle" | "login" | "verify">("idle");
  const request = useRef<AbortController | null>(null);
  const busy = useRef(false);
  useEffect(() => () => request.current?.abort(), []);

  async function reset() {
    if (resetting) return;
    request.current?.abort();
    busy.current = false;
    setStage("idle");
    setResetting(true);
    try {
      if (await onResetSignIn()) {
        setError(null);
        setErrorCode(null);
        setCanReset(false);
        setShowPassword(false);
      }
    } finally { setResetting(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || resetting) return;
    onInteraction();
    const fields = new FormData(event.currentTarget);
    const username = String(fields.get("username") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    setError(null);
    setErrorCode(null);
    setCanReset(false);
    if (!username || !password) {
      setError("Enter your admin username and password. / യൂസർനെയിമും പാസ്‌വേഡും നൽകുക.");
      return;
    }
    busy.current = true;
    setStage("login");
    const controller = new AbortController();
    request.current = controller;
    let credentialsAccepted = false;
    try {
      const result = await apiFetch<AdminLoginResult>("/api/admin/login", {
        method: "POST", signal: controller.signal, json: { username, password },
      });
      if (!result.admin || !Number.isInteger(result.admin.id) || typeof result.admin.username !== "string"
        || typeof result.token !== "string" || !result.token.startsWith("nv4_")) {
        throw new Error("This page and the server are using different sign-in versions. Reload the app once and try again.");
      }
      credentialsAccepted = true;
      saveAdminToken(result.token, result.admin);
      setStage("verify");
      // apiFetch sends the opaque token in the HTTPS JSON body, not in a
      // cookie/header that an embedded preview proxy can silently remove.
      const verified = await apiFetch<{ admin: CachedAdminIdentity }>("/api/admin/me", { signal: controller.signal });
      if (!verified.admin || verified.admin.id !== result.admin.id) throw new Error("Unable to confirm your session. Please reset sign-in and try again.");
      if (!controller.signal.aborted) onAuthenticated(result);
    } catch (err) {
      if (!controller.signal.aborted) {
        setCanReset(credentialsAccepted);
        setErrorCode(err instanceof ClientApiError ? err.code ?? null : null);
        if (credentialsAccepted && err instanceof ClientApiError && err.status === 401) {
          setError("Your password was accepted, but the saved session could not be verified. Reset sign-in below, then tap Login as Admin again.");
        } else setError(err instanceof Error ? err.message : "Unable to sign in. Please try again.");
      }
    } finally {
      busy.current = false;
      if (!controller.signal.aborted) setStage("idle");
    }
  }

  return (
    <form action="/admin/sign-in" method="post" onSubmit={submit} onFocus={onInteraction} className="space-y-4" noValidate>
      <Field label="Admin User ID / Mobile" required hint="Enter your Admin User ID or registered mobile number">
        <Input id="admin-username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off"
          spellCheck={false} placeholder="Enter Admin User ID / Mobile" maxLength={64} required />
      </Field>
      <Field label="Password" required>
        <div className="relative">
          <Input id="admin-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password"
            autoCapitalize="none" spellCheck={false} placeholder="Enter password" required className="pr-16" />
          <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}
            onClick={() => setShowPassword((shown) => !shown)}
            className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-emerald-700">
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
      </Field>
      {error ? (
        <Alert kind="error">
          <p>{error}</p>
          {errorCode ? <p className="mt-1 text-[11px] opacity-80">Reference: {errorCode}</p> : null}
          {canReset ? <Button type="button" variant="outline" size="sm" className="mt-3" loading={resetting} onClick={() => void reset()}>Reset sign-in</Button> : null}
        </Alert>
      ) : null}
      <Button type="submit" variant="secondary" size="lg" loading={stage !== "idle"} disabled={resetting} className="w-full">
        {stage === "login" ? "Signing in…" : stage === "verify" ? "Confirming session…" : "Login as Admin"}
      </Button>
      <p className="text-center text-xs leading-relaxed text-slate-500">
        If this button does not respond, use{" "}
        <a href="/admin/basic" className="font-semibold text-emerald-700 underline">Basic admin login</a>.
        It works without JavaScript.
      </p>
    </form>
  );
}
