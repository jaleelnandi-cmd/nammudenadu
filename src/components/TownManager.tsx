"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { Modal } from "@/components/Modal";
import {
  Alert,
  Button,
  EmptyState,
  Field,
  Input,
  Spinner,
} from "@/components/ui";
import { ClientApiError, apiFetch, clearAdminToken } from "@/lib/client";
import type { TownDTO } from "@/lib/types";

type AdminTownRow = TownDTO & {
  listingCount: number;
  driverCount: number;
};

type FormState = {
  name: string;
  nameMl: string;
  isActive: boolean;
};

const emptyForm = (): FormState => ({
  name: "",
  nameMl: "",
  isActive: true,
});

/**
 * Admin → Manage Towns / Villages
 * Dynamically add new towns (e.g. Moodadi, Thikkodi, Payyoli), edit names,
 * toggle Active/Inactive, or delete.
 */
export function TownManager({
  onSessionExpired,
}: {
  onSessionExpired?: (err?: ClientApiError) => void;
}) {
  const [list, setList] = useState<AdminTownRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminTownRow | "new" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ towns: AdminTownRow[] }>("/api/admin/towns");
      setList(res.towns);
      setError(null);
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not load towns");
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  function openNew() {
    setForm(emptyForm());
    setFormError(null);
    setEditing("new");
  }

  function openEdit(t: AdminTownRow) {
    setForm({
      name: t.name,
      nameMl: t.nameMl,
      isActive: t.isActive,
    });
    setFormError(null);
    setEditing(t);
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editing === "new") {
        await apiFetch("/api/admin/towns", { method: "POST", json: form });
        setNotice(
          `Town "${form.name}" added! It is now available in the user town selector.`,
        );
      } else if (editing) {
        await apiFetch(`/api/admin/towns/${editing.id}`, {
          method: "PATCH",
          json: form,
        });
        setNotice(`Town "${form.name}" updated.`);
      }
      setEditing(null);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401 && onSessionExpired) {
        onSessionExpired(err);
        return;
      }
      setFormError(err instanceof Error ? err.message : "Could not save town");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(t: AdminTownRow) {
    setBusyId(t.id);
    try {
      await apiFetch(`/api/admin/towns/${t.id}`, {
        method: "PATCH",
        json: { isActive: !t.isActive },
      });
      setNotice(`${t.name} is now ${t.isActive ? "hidden" : "active"}.`);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not update town");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(t: AdminTownRow) {
    if (
      !window.confirm(
        `Delete town "${t.name}"? All directory listings inside this town will also be deleted.`,
      )
    )
      return;
    setBusyId(t.id);
    setError(null);
    try {
      await apiFetch(`/api/admin/towns/${t.id}`, { method: "DELETE" });
      setNotice(`Town "${t.name}" deleted.`);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not delete town");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Towns &amp; Villages
          </h2>
          <p className="text-xs text-slate-500">
            {list
              ? `${list.length} total · ${list.filter((t) => t.isActive).length} active`
              : "Loading…"}
          </p>
        </div>
        <Button onClick={openNew}>＋ Add Town</Button>
      </div>

      {notice ? (
        <div className="mt-3">
          <Alert kind="success">{notice}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mt-3">
          <Alert kind="error">{error}</Alert>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
        {list === null ? (
          <div className="flex justify-center py-10 text-slate-400">
            <Spinner />
          </div>
        ) : list.length === 0 ? (
          <EmptyState
            emoji="🏘️"
            title="No towns added yet"
            text="Add your first town or village so users can filter local directories."
            action={<Button onClick={openNew}>Add Town</Button>}
          />
        ) : (
          list.map((t, idx) => {
            const rowTone = !t.isActive
              ? "border-rose-200 bg-rose-50/50"
              : idx % 2 === 0
                ? "border-slate-200 bg-white"
                : "border-blue-200 bg-[#EFF6FF]";
            return (
            <div
              key={t.id}
              className={`rounded-2xl border p-4 shadow-sm ${rowTone}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-bold text-slate-900">
                      📍 {t.name}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        t.isActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {t.isActive ? "Active" : "Hidden"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm font-medium text-emerald-800">
                    {t.nameMl}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {t.listingCount} directory listing
                    {t.listingCount === 1 ? "" : "s"} · {t.driverCount} driver
                    {t.driverCount === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => openEdit(t)}>
                  ✏️ Edit
                </Button>
                <Button
                  size="sm"
                  variant={t.isActive ? "ghost" : "success"}
                  loading={busyId === t.id}
                  onClick={() => void toggleActive(t)}
                >
                  {t.isActive ? "⏸ Hide" : "▶ Activate"}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  className="ml-auto"
                  disabled={busyId === t.id}
                  onClick={() => void remove(t)}
                >
                  Delete
                </Button>
              </div>
            </div>
            );
          })
        )}
      </div>

      <Modal
        open={editing !== null}
        title={editing === "new" ? "Add New Town / Village" : "Edit Town / Village"}
        onClose={() => setEditing(null)}
      >
        <form onSubmit={submitForm} className="space-y-4" noValidate>
          <Field label="Town / Village Name (English)" required>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Moodadi, Thikkodi, Payyoli"
              required
            />
          </Field>
          <Field
            label="Malayalam Name · മലയാളം പേര്"
            hint="Shown alongside the English name in the town selector"
          >
            <Input
              value={form.nameMl}
              onChange={(e) => setForm({ ...form, nameMl: e.target.value })}
              placeholder="e.g. മൂടാടി"
            />
          </Field>
          <label className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-3 ring-1 ring-slate-200">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="h-5 w-5 accent-emerald-700"
            />
            <span className="text-sm">
              <span className="font-semibold text-slate-800">Active</span>
              <span className="block text-xs text-slate-500">
                Visible to users in the town selection popup.
              </span>
            </span>
          </label>

          {formError ? <Alert kind="error">{formError}</Alert> : null}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={saving}>
              {editing === "new" ? "Add Town" : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
