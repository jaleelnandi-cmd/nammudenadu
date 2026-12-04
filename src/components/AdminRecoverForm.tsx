"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Alert, Button, Field, Input, buttonClass } from "@/components/ui";
import { apiFetch } from "@/lib/client";

/**
 * Admin recovery. The admin proves ownership with the secret recovery mobile
 * number (never displayed anywhere in the app) and may reset the admin ID,
 * the password, or both.
 */
export function AdminRecoverForm() {
  const [mobile, setMobile] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!newUsername.trim() && !newPassword) {
      setError("Enter a new admin ID, a new password, or both.");
      return;
    }
    if (newPassword && newPassword !== confirm) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ message: string; username: string }>("/api/admin/recover", {
        method: "POST",
        json: {
          mobile,
          newUsername: newUsername.trim() || undefined,
          newPassword: newPassword || undefined,
        },
      });
      setDone(`${res.message} Admin ID: ${res.username}`);
      setMobile("");
      setNewPassword("");
      setConfirm("");
      setNewUsername("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recovery failed");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <Alert kind="success">{done}</Alert>
        <Link href="/admin/login" className={buttonClass("secondary", "lg", "w-full")}>
          Go to Admin Login
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Recovery Mobile Number" required hint="The admin's registered recovery number">
        <Input
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          placeholder="10-digit mobile number"
          maxLength={15}
          required
        />
      </Field>
      <Field label="New Admin ID">
        <Input
          autoComplete="off"
          value={newUsername}
          onChange={(e) => setNewUsername(e.target.value)}
          placeholder="Leave blank to keep current ID"
          maxLength={64}
        />
      </Field>
      <Field label="New Password">
        <div className="relative">
          <Input
            type={showPw ? "text" : "password"}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Leave blank to keep current password"
            maxLength={72}
            className="pr-16"
          />
          <button
            type="button"
            onClick={() => setShowPw((s) => !s)}
            className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-emerald-700"
          >
            {showPw ? "Hide" : "Show"}
          </button>
        </div>
      </Field>
      {newPassword ? (
        <Field label="Confirm New Password" required>
          <Input
            type={showPw ? "text" : "password"}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Re-enter new password"
            maxLength={72}
            required
          />
        </Field>
      ) : null}

      {error ? <Alert kind="error">{error}</Alert> : null}

      <Button type="submit" size="lg" loading={loading} className="w-full" variant="secondary">
        Recover Admin Access
      </Button>
      <p className="text-center text-xs text-slate-500">
        <Link href="/admin/login" className="font-semibold text-emerald-700">
          Back to admin login
        </Link>
      </p>
    </form>
  );
}
