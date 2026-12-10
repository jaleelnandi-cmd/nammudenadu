"use client";
import { AdminScrollingNotices } from "@/components/AdminScrollingNotices";
import { getCardEffectMode, setCardEffectMode, type CardEffectMode } from "@/components/CardTransition";

import { useState, type FormEvent } from "react";

import { Alert, Button, Card, Field, Input } from "@/components/ui";
import {
  ClientApiError,
  apiFetch,
  saveAdminToken,
  type CachedAdminIdentity,
} from "@/lib/client";

/**
 * Admin Settings / Security Panel
 * Allows the admin to change their Admin User ID (mobile number / username)
 * and/or Password persistently in PostgreSQL.
 */
export function AdminSettings({
  currentAdmin,
  onCredentialsUpdated,
  onSessionExpired,
}: {
  currentAdmin: CachedAdminIdentity;
  onCredentialsUpdated: (admin: CachedAdminIdentity) => void;
  onSessionExpired?: (err?: ClientApiError) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newUsername, setNewUsername] = useState(currentAdmin.username);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!currentPassword) {
      setError("Please enter your current password to confirm changes.");
      return;
    }

    const trimmedUser = newUsername.trim();
    const userChanged =
      trimmedUser.length > 0 &&
      trimmedUser.toLowerCase() !== currentAdmin.username.toLowerCase();

    if (!userChanged && !newPassword) {
      setError("Change the Admin User ID or enter a New Password to update.");
      return;
    }

    if (newPassword) {
      if (newPassword.length < 6) {
        setError("New password must be at least 6 characters.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("New password and confirmation do not match.");
        return;
      }
    }

    setSaving(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        message: string;
        admin: CachedAdminIdentity;
        token: string;
      }>("/api/admin/settings", {
        method: "POST",
        json: {
          currentPassword,
          newUsername: userChanged ? trimmedUser : undefined,
          newPassword: newPassword || undefined,
        },
      });

      if (res.token && res.admin) {
        saveAdminToken(res.token, res.admin);
        onCredentialsUpdated(res.admin);
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(
        `Saved! Admin User ID is now "${res.admin.username}". Older sessions on other devices have been signed out.`,
      );
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401 && err.code) {
        if (err.code !== "ADMIN_CREDENTIALS_INVALID" && onSessionExpired) {
          onSessionExpired(err);
          return;
        }
      }
      setError(
        err instanceof Error ? err.message : "Could not update admin settings",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <AdminScrollingNotices />
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">
          Admin Settings &amp; Security
        </h2>
        <p className="text-xs text-slate-500">
          Update your Admin User ID (mobile number) or Password. Changes are saved
          permanently in the database.
        </p>
      </div>

      <Card>
        <div className="mb-4 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3 ring-1 ring-slate-200">
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Current Admin User ID
            </span>
            <span className="font-mono text-base font-extrabold text-slate-900">
              {currentAdmin.username}
            </span>
          </div>
          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
            Active
          </span>
        </div>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field
            label="Admin User ID (Mobile Number / ID)"
            hint="Used to sign in to the Admin Panel"
          >
            <Input
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="e.g. 9961895075"
              autoComplete="off"
              maxLength={64}
            />
          </Field>

          <Field
            label="New Password"
            hint="Leave blank to keep your current password (minimum 6 characters)"
          >
            <div className="relative">
              <Input
                type={showPasswords ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password (optional)"
                autoComplete="new-password"
                maxLength={72}
                className="pr-16"
              />
              <button
                type="button"
                onClick={() => setShowPasswords((s) => !s)}
                className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-emerald-700"
              >
                {showPasswords ? "Hide" : "Show"}
              </button>
            </div>
          </Field>

          {newPassword ? (
            <Field label="Confirm New Password" required>
              <Input
                type={showPasswords ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                maxLength={72}
                required
              />
            </Field>
          ) : null}

          <Field
            label="Current Password"
            required
            hint="Required to authorize changes to your Admin ID or Password"
          >
            <Input
              type={showPasswords ? "text" : "password"}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              autoComplete="current-password"
              required
            />
          </Field>

          {error ? <Alert kind="error">{error}</Alert> : null}
          {success ? <Alert kind="success">{success}</Alert> : null}

          <Button type="submit" size="lg" loading={saving} className="w-full">
            {saving ? "Saving changes…" : "Save Admin Credentials"}
          </Button>
        </form>
      <div className="mt-4 rounded-2xl border border-slate-400 bg-white p-4 shadow-sm">
        <div className="text-sm font-extrabold text-slate-900">Card Open Transition (Fast Device &amp; Network Only)</div>
        <div className="mt-1 text-xs text-slate-600">Default is Color Shift &amp; Vanish. Slow networks/devices open directly.</div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(["color-vanish", "glass-shatter", "off"] as CardEffectMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => { setCardEffectMode(m); window.location.reload(); }}
              className="rounded-xl border border-slate-400 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-emerald-50 active:border-2 active:border-emerald-800"
            >
              {m === "color-vanish" ? "1. Color Shift & Vanish (Live)" : m === "glass-shatter" ? "2. Glass Shatter & Fall" : "Off (Direct)"}
            </button>
          ))}
        </div>
      </div>

      </Card>
    </div>
  );
}
