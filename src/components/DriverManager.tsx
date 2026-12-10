"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { Modal } from "@/components/Modal";
import {
  Alert,
  Button,
  CallButton,
  EmptyState,
  Field,
  Input,
  MobileText,
  Select,
  Spinner,
  Textarea,
} from "@/components/ui";
import type { VehicleCategory } from "@/db/schema";
import { CATEGORIES, getCategory } from "@/lib/categories";
import { apiFetch, clearAdminToken, ClientApiError } from "@/lib/client";
import type { DriverAdminDTO, TownDTO } from "@/lib/types";

type FormState = {
  name: string;
  mobile: string;
  vehicleCategory: VehicleCategory;
  townId: string;
  vehicleNumber: string;
  vehicleNotes: string;
  isActive: boolean;
};

const emptyForm = (defaultTownId = ""): FormState => ({
  name: "",
  mobile: "",
  vehicleCategory: "auto",
  townId: defaultTownId,
  vehicleNumber: "",
  vehicleNotes: "",
  isActive: true,
});

export function DriverManager({ onSessionExpired }: { onSessionExpired?: (error?: ClientApiError) => void } = {}) {
  const router = useRouter();
  const [list, setList] = useState<DriverAdminDTO[] | null>(null);
  const [towns, setTowns] = useState<TownDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<VehicleCategory | "all">("all");
  const [search, setSearch] = useState("");

  const [editing, setEditing] = useState<DriverAdminDTO | "new" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [res, townRes] = await Promise.all([
        apiFetch<{ drivers: DriverAdminDTO[] }>("/api/admin/drivers"),
        apiFetch<{ towns: TownDTO[] }>("/api/admin/towns"),
      ]);
      setList(res.drivers);
      setTowns(townRes.towns);
      setError(null);
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else {
          clearAdminToken();
          router.replace("/admin/login");
        }
        return;
      }
      setError(err instanceof Error ? err.message : "Could not load vehicle numbers");
    }
  }, [router, onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const visible = useMemo(() => {
    if (!list) return [];
    const q = search.trim().toLowerCase();
    return list.filter(
      (d) =>
        (filter === "all" || d.vehicleCategory === filter) &&
        (!q ||
          d.name.toLowerCase().includes(q) ||
          d.mobile.includes(q) ||
          d.vehicleNumber.toLowerCase().includes(q) ||
          (d.vehicleNotes ?? "").toLowerCase().includes(q)),
    );
  }, [list, filter, search]);

  function openNew() {
    setForm({
      ...emptyForm(towns[0] ? String(towns[0].id) : ""),
      vehicleCategory: filter === "all" ? "auto" : filter,
    });
    setFormError(null);
    setEditing("new");
  }

  function openEdit(d: DriverAdminDTO) {
    setForm({
      name: d.name,
      mobile: d.mobile,
      vehicleCategory: d.vehicleCategory,
      townId: d.townId ? String(d.townId) : "",
      vehicleNumber: d.vehicleNumber,
      vehicleNotes: d.vehicleNotes ?? "",
      isActive: d.isActive,
    });
    setFormError(null);
    setEditing(d);
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const townId = form.townId ? Number(form.townId) : null;
      if (editing === "new") {
        await apiFetch("/api/admin/drivers", {
          method: "POST",
          json: { ...form, townId },
        });
        setNotice(`"${form.name}" added to directory.`);
      } else if (editing) {
        await apiFetch(`/api/admin/drivers/${editing.id}`, {
          method: "PATCH",
          json: { ...form, townId },
        });
        setNotice(`"${form.name}" updated.`);
      }
      setEditing(null);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setFormError(err instanceof Error ? err.message : "Could not save details");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(d: DriverAdminDTO) {
    setBusyId(d.id);
    setError(null);
    try {
      await apiFetch(`/api/admin/drivers/${d.id}`, {
        method: "PATCH",
        json: { isActive: !d.isActive },
      });
      setNotice(`${d.name} is now ${d.isActive ? "inactive" : "active"}.`);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not update status");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(d: DriverAdminDTO) {
    if (!window.confirm(`Delete "${d.name}" (${d.vehicleNumber})? This cannot be undone.`)) return;
    setBusyId(d.id);
    setError(null);
    try {
      await apiFetch(`/api/admin/drivers/${d.id}`, { method: "DELETE" });
      setNotice(`"${d.name}" deleted.`);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not delete entry");
    } finally {
      setBusyId(null);
    }
  }

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    list?.forEach((d) => map.set(d.vehicleCategory, (map.get(d.vehicleCategory) ?? 0) + 1));
    return map;
  }, [list]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Nattu Vandi Directory</h2>
          <p className="text-xs text-slate-500">
            {list ? `${list.length} total Â· ${list.filter((d) => d.isActive).length} active` : "Loadingâ€¦"}
          </p>
        </div>
        <Button onClick={openNew}>ï¼‹ Add Vehicle</Button>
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

      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
          All {list ? `(${list.length})` : ""}
        </FilterChip>
        {CATEGORIES.map((c) => (
          <FilterChip key={c.slug} active={filter === c.slug} onClick={() => setFilter(c.slug)}>
            {c.emoji} {c.name} ({counts.get(c.slug) ?? 0})
          </FilterChip>
        ))}
      </div>

      <div className="mt-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, mobile, vehicle number or time"
        />
      </div>

      <div className="mt-4 space-y-3">
        {list === null ? (
          error ? (
            <div className="rounded-2xl border border-slate-200 p-4 text-center">
              <p className="mb-3 text-sm text-slate-600">Directory entries could not be loaded.</p>
              <Button onClick={() => void load()}>Retry</Button>
            </div>
          ) : (
            <div role="status" className="flex justify-center py-10 text-slate-400">
              <Spinner />
              <span className="sr-only">Loadingâ€¦</span>
            </div>
          )
        ) : visible.length === 0 ? (
          <EmptyState
            emoji="ðŸ›º"
            title="No vehicles found"
            text="Add driver name, mobile number, vehicle number and timing."
            action={<Button onClick={openNew}>Add Vehicle</Button>}
          />
        ) : (
          visible.map((d, idx) => {
            const cat = getCategory(d.vehicleCategory);
            const rowTone = !d.isActive
              ? "border-rose-200 bg-rose-50/50"
              : idx % 2 === 0
                ? "border-slate-200 bg-white"
                : "border-blue-200 bg-[#EFF6FF]";
            return (
              <div key={d.id} className={`rounded-2xl border p-4 shadow-sm ${rowTone}`}>
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${cat?.gradient ?? "from-slate-400 to-slate-600"} text-xl`}
                    aria-hidden="true"
                  >
                    {cat?.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-slate-900">{d.name}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          d.isActive ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {d.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-slate-700">
                      <MobileText mobile={d.mobile} />
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-md bg-white px-2 py-0.5 font-mono font-bold text-slate-900">
                        {d.vehicleNumber}
                      </span>
                      <span className="text-slate-500">{cat?.name}</span>
                      {d.townName ? (
                        <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-emerald-800 ring-1 ring-emerald-200">
                          ðŸ“ {d.townName}
                        </span>
                      ) : null}
                    </p>
                    {d.vehicleNotes ? (
                      <p className="mt-1.5 text-xs font-semibold text-slate-700">
                        ðŸ•’ {d.vehicleNotes}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => openEdit(d)}>
                    âœï¸ Edit
                  </Button>
                  <Button
                    size="sm"
                    variant={d.isActive ? "ghost" : "success"}
                    loading={busyId === d.id}
                    onClick={() => void toggleActive(d)}
                  >
                    {d.isActive ? "â¸ Hide" : "â–¶ Show"}
                  </Button>
                  <CallButton mobile={d.mobile} size="sm" variant="ghost" label="Call" />
                  <Button
                    size="sm"
                    variant="danger"
                    className="ml-auto"
                    disabled={busyId === d.id}
                    onClick={() => void remove(d)}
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
        title={editing === "new" ? "Add Vehicle / Driver Number" : "Edit Vehicle / Driver Number"}
        onClose={() => setEditing(null)}
      >
        <form onSubmit={submitForm} className="space-y-4" noValidate>
          <Field label="Driver / Owner Name" required>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Name / à´ªàµ‡à´°àµ"
              required
            />
          </Field>
          <Field label="Mobile Number" required>
            <Input
              type="tel"
              inputMode="numeric"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              placeholder="10-digit mobile number"
              required
            />
          </Field>
          <Field label="Vehicle Number" required>
            <Input
              value={form.vehicleNumber}
              onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value.toUpperCase() })}
              placeholder="KL-07-AB-1234"
              required
            />
          </Field>
          <Field label="Running Time / Availability (Day / Night / Time)">
            <Textarea
              rows={2}
              value={form.vehicleNotes}
              onChange={(e) => setForm({ ...form, vehicleNotes: e.target.value })}
              placeholder="e.g. Day duty (6 AM - 7 PM) / Night service / 24x7"
            />
          </Field>
          <Field label="Vehicle Category" required>
            <Select
              value={form.vehicleCategory}
              onChange={(e) =>
                setForm({ ...form, vehicleCategory: e.target.value as VehicleCategory })
              }
            >
              {CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.emoji} {c.name} â€“ {c.subtitle}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Town / Village">
            <Select
              value={form.townId}
              onChange={(e) => setForm({ ...form, townId: e.target.value })}
            >
              <option value="">All Towns</option>
              {towns.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  ðŸ“ {t.name} ({t.nameMl})
                </option>
              ))}
            </Select>
          </Field>
          <label className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-3 ring-1 ring-slate-200">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="h-5 w-5 accent-emerald-700"
            />
            <span className="text-sm font-semibold text-slate-800">
              Show in public directory
            </span>
          </label>

          {formError ? <Alert kind="error">{formError}</Alert> : null}

          <div className="flex gap-2 pt-1">
            <Button type="button" variant="outline" className="flex-1" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={saving}>
              {editing === "new" ? "Save" : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
        active ? "bg-white text-slate-900" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
      }`}
    >
      {children}
    </button>
  );
}
