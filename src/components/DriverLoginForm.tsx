"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { Alert, Button, Field, Input } from "@/components/ui";
import {
  apiFetch,
  clearDriverToken,
  getDriverToken,
  saveDriverToken,
} from "@/lib/client";
import type { DriverSessionDTO } from "@/lib/types";

/**
 * Driver Login – Mobile Number (User ID) + Password issued by the admin.
 * On success the server sets a 1-year cookie AND returns a Bearer token so
 * the driver is auto-routed to the dashboard on every future visit until Logout.
 */
export function DriverLoginForm() {
  const router = useRouter();
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    router.prefetch("/driver");
    const tok = getDriverToken();
    if (!tok) return;
    let cancelled = false;
    apiFetch<{ driver: DriverSessionDTO }>("/api/driver/me")
      .then((res) => {
        if (!cancelled) {
          saveDriverToken(tok, res.driver);
          router.replace("/driver");
        }
      })
      .catch(() => {
        clearDriverToken();
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ driver: DriverSessionDTO; token: string }>(
        "/api/driver/login",
        { method: "POST", json: { mobile, password } },
      );
      if (res.token) {
        saveDriverToken(res.token, res.driver);
      }
      router.push("/driver");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Mobile Number (User ID)" required>
        <Input
          type="tel"
          inputMode="numeric"
          autoComplete="username"
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          placeholder="10-digit mobile number"
          maxLength={15}
          required
        />
      </Field>
      <Field label="Password" required>
        <div className="relative">
          <Input
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            required
            className="pr-16"
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-emerald-700"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
      </Field>

      {error ? <Alert kind="error">{error}</Alert> : null}

      <Button type="submit" size="lg" loading={loading} className="w-full">
        {loading ? "Opening Driver Portal…" : "Login to Driver Portal"}
      </Button>

      <p className="text-center text-xs leading-relaxed text-slate-500">
        You will stay logged in on this phone until you tap <strong>Logout</strong>.<br />
        No sign-up here – accounts are created by the admin. Forgot your password? Ask the admin to
        reset it.
      </p>
    </form>
  );
}
