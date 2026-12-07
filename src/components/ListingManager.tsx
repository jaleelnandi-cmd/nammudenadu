"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";
import { Alert, Button, EmptyState, Field, Input, Select, Spinner, Textarea } from "@/components/ui";
import type { DirectoryCategory } from "@/db/schema";
import { ClientApiError, apiFetch, clearAdminToken } from "@/lib/client";
import {
  DIRECTORY_CATEGORIES,
  SERVICE_TYPES,
  getDirectoryCategory,
  getSubCategoriesForCategory,
  isGlobalDirectoryCategory,
} from "@/lib/directory";
import type { DirectoryListingDTO, TownDTO } from "@/lib/types";
import { displayPhone } from "@/lib/utils";

type CustomSubSection = {
  id?: number;
  slug: string;
  title: string;
  titleMl?: string;
  parentSlug: string;
  emoji?: string;
  isActive?: boolean;
};

type FormState = {
  townId: string;
  category: DirectoryCategory;
  serviceType: string;
  name: string;
  address: string;
  phone: string;
  notes: string;
  isActive: boolean;
};

const emptyForm = (defaultTownId: string): FormState => ({
  townId: defaultTownId,
  category: "shop",
  serviceType: "garments",
  name: "",
  address: "",
  phone: "",
  notes: "",
  isActive: true,
});

function getLast9Digits(phone: unknown): string {
  try {
    const digits = String(phone ?? "").replace(/\D/g, "");
    return digits.length >= 9 ? digits.slice(-9) : "";
  } catch {
    return "";
  }
}

export function ListingManager({
  onSessionExpired,
  subAdminOnly = false,
}: {
  onSessionExpired?: (err?: ClientApiError) => void;
  subAdminOnly?: boolean;
}) {
  const [listings, setListings] = useState<DirectoryListingDTO[] | null>(null);
  const [towns, setTowns] = useState<TownDTO[]>([]);
  const [customSections, setCustomSections] = useState<CustomSubSection[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [townFilter, setTownFilter] = useState<string>("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [subCatFilter, setSubCatFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [repeatsOnly, setRepeatsOnly] = useState(false);
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);

  const [openAddEnabled, setOpenAddEnabled] = useState<boolean | null>(null);
  const [togglingOpenAdd, setTogglingOpenAdd] = useState(false);

  // Add / Edit modal
  const [editing, setEditing] = useState<DirectoryListingDTO | "new" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm(""));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Add Sub-section modal (e.g., Garments under Shops)
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subParent, setSubParent] = useState<string>("shop");
  const [subName, setSubName] = useState("");
  const [subNameMl, setSubNameMl] = useState("");
  const [subEmoji, setSubEmoji] = useState("👕");
  const [subSaving, setSubSaving] = useState(false);
  const [subError, setSubError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [listingRes, townRes] = await Promise.all([
        apiFetch<{ listings?: DirectoryListingDTO[] }>("/api/admin/listings"),
        apiFetch<{ towns?: TownDTO[] }>("/api/admin/towns"),
      ]);
      setListings(Array.isArray(listingRes?.listings) ? listingRes.listings : []);
      setTowns(Array.isArray(townRes?.towns) ? townRes.towns : []);
      setError(null);

      try {
        const secRes = await fetch("/api/admin/sections", { cache: "no-store" });
        if (secRes.ok) {
          const secData = await secRes.json();
          if (Array.isArray(secData?.sections)) {
            setCustomSections(secData.sections);
          }
        }
      } catch {
        // ignore if sections table is empty
      }
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setListings((prev) => prev ?? []);
      setError(err instanceof Error ? err.message : "Could not load directory listings");
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void load();
    void fetch("/api/open-add", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.enabled === "boolean") setOpenAddEnabled(d.enabled);
      })
      .catch(() => null);
  }, [load]);

  const allItems = listings ?? [];

  const last9CountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allItems) {
      const k = getLast9Digits(item.phone);
      if (k) map.set(k, (map.get(k) ?? 0) + 1);
    }
    return map;
  }, [allItems]);

  const repeatCount = useMemo(
    () =>
      allItems.filter((item) => {
        const k = getLast9Digits(item.phone);
        return k ? (last9CountMap.get(k) ?? 0) > 1 : false;
      }).length,
    [allItems, last9CountMap],
  );

  const availableSubCategories = useMemo(() => {
    const parent = catFilter === "all" ? "shop" : catFilter;
    const mapped = customSections.map((s) => ({
      id: s.id ?? 0,
      slug: s.slug,
      title: s.title,
      titleMl: s.titleMl ?? s.title,
      parentSlug: s.parentSlug,
      emoji: s.emoji ?? "📌",
      isTownSpecific: s.parentSlug === "shop",
      sortOrder: 50,
      isActive: s.isActive !== false,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    return getSubCategoriesForCategory(parent, mapped);
  }, [catFilter, customSections]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (townFilter === "global" && !item.isGlobal) return false;
      if (
        townFilter !== "all" &&
        townFilter !== "global" &&
        String(item.townId ?? "") !== townFilter
      ) {
        return false;
      }
      if (catFilter !== "all" && item.category !== catFilter) return false;
      if (subCatFilter !== "all" && (item.serviceType || "") !== subCatFilter) return false;
      if (repeatsOnly) {
        const k = getLast9Digits(item.phone);
        if (!k || (last9CountMap.get(k) ?? 0) <= 1) return false;
      }
      if (q) {
        const hay = [
          item.name,
          item.phone,
          item.address,
          item.townName,
          item.category,
          item.serviceType,
          item.notes,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, townFilter, catFilter, subCatFilter, repeatsOnly, last9CountMap, search]);

  function openNew() {
    const defaultTown =
      townFilter !== "all" && townFilter !== "global"
        ? townFilter
        : towns[0]
          ? String(towns[0].id)
          : "";
    setForm(emptyForm(defaultTown));
    setFormError(null);
    setEditing("new");
  }

  function openEdit(item: DirectoryListingDTO) {
    setForm({
      townId: item.townId ? String(item.townId) : towns[0] ? String(towns[0].id) : "",
      category: item.category,
      serviceType: item.serviceType || "garments",
      name: item.name,
      address: item.address || "",
      phone: item.phone || "",
      notes: item.notes || "",
      isActive: Boolean(item.isActive),
    });
    setFormError(null);
    setEditing(item);
  }

  async function saveForm(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFormError(null);
    try {
      const isGlobal = isGlobalDirectoryCategory(form.category);
      const payload: Record<string, unknown> = {
        category: form.category,
        isGlobal,
        townId: isGlobal ? null : form.townId ? Number(form.townId) : null,
        serviceType:
          form.category === "service" || form.category === "shop"
            ? form.serviceType || null
            : null,
        name: form.name.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        notes: form.notes.trim(),
        isActive: form.isActive,
      };
      if (editing === "new") {
        await apiFetch("/api/admin/listings", { method: "POST", json: payload });
        setNotice("Added listing.");
      } else {
        await apiFetch(`/api/admin/listings/${editing.id}`, { method: "PATCH", json: payload });
        setNotice("Updated listing.");
      }
      setEditing(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save listing");
    } finally {
      setSaving(false);
    }
  }

  async function quickMove(
    item: DirectoryListingDTO,
    nextCategory: DirectoryCategory,
    nextTownIdRaw: string,
  ) {
    setBusyId(item.id);
    setError(null);
    try {
      const isGlobal = isGlobalDirectoryCategory(nextCategory);
      const nextTownId = isGlobal ? null : nextTownIdRaw ? Number(nextTownIdRaw) : item.townId;
      await apiFetch(`/api/admin/listings/${item.id}`, {
        method: "PATCH",
        json: {
          category: nextCategory,
          isGlobal,
          townId: nextTownId,
        },
      });
      setNotice(`Moved "${item.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not move item");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(item: DirectoryListingDTO) {
    if (subAdminOnly) return;
    setBusyId(item.id);
    setError(null);
    try {
      await apiFetch(`/api/admin/listings/${item.id}`, { method: "DELETE" });
      setNotice(`Deleted "${item.name}".`);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not delete listing");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleOpenAdd() {
    setTogglingOpenAdd(true);
    try {
      const nextVal = !(openAddEnabled !== false);
      const res = await apiFetch<{ enabled?: boolean }>("/api/open-add", {
        method: "POST",
        json: { enabled: nextVal },
      });
      const updated = typeof res?.enabled === "boolean" ? res.enabled : nextVal;
      setOpenAddEnabled(updated);
      setNotice(updated ? "Public Open Add is ON." : "Public Open Add is STOPPED.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update Open Add setting");
    } finally {
      setTogglingOpenAdd(false);
    }
  }

  async function createSubSection(e: FormEvent) {
    e.preventDefault();
    if (!subName.trim()) {
      setSubError("Enter sub-section name.");
      return;
    }
    setSubSaving(true);
    setSubError(null);
    try {
      const res = await fetch("/api/admin/sections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: subName.trim(),
          titleMl: subNameMl.trim() || subName.trim(),
          parentSlug: subParent,
          emoji: subEmoji.trim() || "📌",
        }),
      });
      const data = await res.json().catch(() => ({}));
      const slug =
        data?.section?.slug ||
        subName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_");
      setCustomSections((prev) => [
        ...prev.filter((s) => s.slug !== slug),
        {
          slug,
          title: subName.trim(),
          titleMl: subNameMl.trim() || subName.trim(),
          parentSlug: subParent,
          emoji: subEmoji.trim() || "📌",
          isActive: true,
        },
      ]);
      setSubName("");
      setSubNameMl("");
      setSubModalOpen(false);
      setNotice(`Added sub-section "${data?.section?.title || slug}".`);
    } catch (err) {
      setSubError(err instanceof Error ? err.message : "Could not add sub-section");
    } finally {
      setSubSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Directory &amp; Numbers</h2>
          <p className="text-xs text-slate-500">
            {listings === null
              ? "Loading numbers…"
              : `Showing ${visible.length} of ${allItems.length} numbers`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSubParent(catFilter === "all" ? "shop" : catFilter);
              setSubError(null);
              setSubModalOpen(true);
            }}
          >
            + Sub-Section
          </Button>
          <Button type="button" size="sm" onClick={openNew}>
            + Add Number
          </Button>
        </div>
      </div>

      {error ? <Alert kind="error">{error}</Alert> : null}
      {notice ? <Alert kind="success">{notice}</Alert> : null}

      {/* Total Numbers -> Section Menu + Open Add Toggle */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSectionMenuOpen((o) => !o)}
            className="rounded-xl bg-white px-4 py-2.5 text-left shadow-sm ring-1 ring-slate-200 hover:bg-emerald-50/60"
          >
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Total Numbers — Click for Section Menu
            </div>
            <div className="text-xl font-black text-slate-900">
              {allItems.length}{" "}
              <span className="text-xs font-semibold text-emerald-700">
                ({sectionMenuOpen ? "Hide ▲" : "Sections ▼"})
              </span>
            </div>
          </button>

          <button
            type="button"
            disabled={togglingOpenAdd}
            onClick={() => void toggleOpenAdd()}
            className={`rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${
              openAddEnabled === false
                ? "bg-rose-700 text-white hover:bg-rose-800"
                : "bg-amber-100 text-amber-950 ring-1 ring-amber-300 hover:bg-amber-200"
            }`}
          >
            {togglingOpenAdd
              ? "Updating…"
              : openAddEnabled === false
                ? "⛔ Open Add Stopped (Allow)"
                : "🛑 Stop Open Add"}
          </button>
        </div>

        {sectionMenuOpen ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setCatFilter("all");
                setSubCatFilter("all");
                setSectionMenuOpen(false);
              }}
              className={`rounded-xl border px-3 py-2 text-left text-xs font-bold ${
                catFilter === "all"
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-800"
              }`}
            >
              <div>All Sections</div>
              <div className="mt-0.5 text-sm font-black">{allItems.length}</div>
            </button>
            {DIRECTORY_CATEGORIES.map((c) => {
              const cnt = allItems.filter((item) => item.category === c.slug).length;
              const active = catFilter === c.slug;
              return (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => {
                    setCatFilter(c.slug);
                    setSubCatFilter("all");
                    setSectionMenuOpen(false);
                  }}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-bold ${
                    active
                      ? "border-emerald-700 bg-emerald-700 text-white"
                      : "border-slate-200 bg-white text-slate-800"
                  }`}
                >
                  <div>
                    {c.emoji} {c.name}
                  </div>
                  <div className="mt-0.5 text-sm font-black">{cnt}</div>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Filters + Repeat 9-digit toggle */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        <Input
          placeholder="Search name, phone, town…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={townFilter} onChange={(e) => setTownFilter(e.target.value)}>
          <option value="all">All Towns &amp; Common</option>
          <option value="global">🌐 Common (All Towns)</option>
          {towns.map((t) => (
            <option key={t.id} value={String(t.id)}>
              📍 {t.name}
            </option>
          ))}
        </Select>
        <Select
          value={catFilter}
          onChange={(e) => {
            setCatFilter(e.target.value);
            setSubCatFilter("all");
          }}
        >
          <option value="all">All Sections</option>
          {DIRECTORY_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.emoji} {c.name}
            </option>
          ))}
        </Select>
        <div className="flex gap-2">
          <Select
            value={subCatFilter}
            onChange={(e) => setSubCatFilter(e.target.value)}
            className="flex-1"
          >
            <option value="all">All Sub-Sections</option>
            {availableSubCategories.map((sub) => (
              <option key={sub.slug} value={sub.slug}>
                {sub.emoji} {sub.name}
              </option>
            ))}
          </Select>
          <button
            type="button"
            onClick={() => setRepeatsOnly((v) => !v)}
            className={`whitespace-nowrap rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              repeatsOnly
                ? "bg-rose-700 text-white"
                : "bg-rose-50 text-rose-900 ring-1 ring-rose-200 hover:bg-rose-100"
            }`}
          >
            🔁 Repeats ({repeatCount})
          </button>
        </div>
      </div>

      {/* Listings */}
      {listings === null ? (
        <div className="flex justify-center py-10 text-slate-400">
          <Spinner />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          emoji="📒"
          title="No numbers match current filter"
          text="Clear search/filters or click + Add Number."
          action={<Button onClick={openNew}>+ Add Number</Button>}
        />
      ) : (
        <div className="space-y-2.5">
          {visible.map((item, idx) => {
            const cat = getDirectoryCategory(item.category);
            const l9 = getLast9Digits(item.phone);
            const isRepeat9 = Boolean(l9 && (last9CountMap.get(l9) ?? 0) > 1);
            const rowBg = isRepeat9
              ? "bg-rose-50 border-rose-300 ring-1 ring-rose-200"
              : idx % 2 === 0
                ? "bg-white border-slate-200"
                : "bg-sky-100 border-sky-200";

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-3.5 shadow-sm transition ${rowBg}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-900 px-2 text-xs font-extrabold text-white">
                        #{idx + 1}
                      </span>
                      <span className="font-extrabold text-slate-900">{item.name}</span>
                      <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
                        {cat?.emoji ?? "📌"} {cat?.name ?? item.category}
                      </span>
                      {item.townName ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                          📍 {item.townName}
                        </span>
                      ) : (
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800 ring-1 ring-sky-200">
                          🌐 Common
                        </span>
                      )}
                      {isRepeat9 ? (
                        <span className="rounded-full bg-rose-700 px-2 py-0.5 text-[11px] font-extrabold text-white">
                          ⚠ Same Last 9 Digits ({l9})
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1 text-sm font-bold text-slate-800">
                      📞 {displayPhone(item.phone) || item.phone}
                      {item.address ? (
                        <span className="ml-2 text-xs font-normal text-slate-600">
                          · {item.address}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Quick Move + Edit + Delete */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      aria-label="Move section"
                      disabled={busyId === item.id}
                      value={item.category}
                      onChange={(e) =>
                        void quickMove(
                          item,
                          e.target.value as DirectoryCategory,
                          item.townId ? String(item.townId) : towns[0] ? String(towns[0].id) : "",
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                    >
                      {DIRECTORY_CATEGORIES.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          Move → {c.name}
                        </option>
                      ))}
                    </select>

                    {!isGlobalDirectoryCategory(item.category) && towns.length > 0 ? (
                      <select
                        aria-label="Move town"
                        disabled={busyId === item.id}
                        value={item.townId ? String(item.townId) : ""}
                        onChange={(e) => void quickMove(item, item.category, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                      >
                        {towns.map((t) => (
                          <option key={t.id} value={String(t.id)}>
                            Town: {t.name}
                          </option>
                        ))}
                      </select>
                    ) : null}

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === item.id}
                      onClick={() => openEdit(item)}
                    >
                      Edit
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      loading={busyId === item.id}
                      onClick={() => void remove(item)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Listing Modal */}
      <Modal
        open={editing !== null}
        title={editing === "new" ? "Add Number / Listing" : "Edit Listing"}
        onClose={() => setEditing(null)}
      >
        <form onSubmit={(e) => void saveForm(e)} className="space-y-3">
          <Field label="Section" required>
            <Select
              value={form.category}
              onChange={(e) =>
                setForm((f) => ({ ...f, category: e.target.value as DirectoryCategory }))
              }
            >
              {DIRECTORY_CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </Select>
          </Field>

          {!isGlobalDirectoryCategory(form.category) ? (
            <Field label="Town / Village" required>
              <Select
                value={form.townId}
                onChange={(e) => setForm((f) => ({ ...f, townId: e.target.value }))}
              >
                {towns.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.name} ({t.nameMl})
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          {form.category === "shop" || form.category === "service" ? (
            <Field label="Sub-Section">
              <Select
                value={form.serviceType}
                onChange={(e) => setForm((f) => ({ ...f, serviceType: e.target.value }))}
              >
                {getSubCategoriesForCategory(form.category).map((sub) => (
                  <option key={sub.slug} value={sub.slug}>
                    {sub.emoji} {sub.name}
                  </option>
                ))}
                {form.category === "service"
                  ? SERVICE_TYPES.filter(
                      (st) => !getSubCategoriesForCategory("service").some((s) => s.slug === st.slug),
                    ).map((st) => (
                      <option key={st.slug} value={st.slug}>
                        {st.emoji} {st.name}
                      </option>
                    ))
                  : null}
              </Select>
            </Field>
          ) : null}

          <Field label="Name" required>
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </Field>

          <Field label="Phone Number" required>
            <Input
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              required
            />
          </Field>

          <Field label="Address / Place">
            <Input
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            />
          </Field>

          <Field label="Notes">
            <Textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </Field>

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
              {editing === "new" ? "Save Number" : "Update"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Sub-Section Modal */}
      <Modal
        open={subModalOpen}
        title="Add Sub-Section"
        onClose={() => setSubModalOpen(false)}
      >
        <form onSubmit={(e) => void createSubSection(e)} className="space-y-3">
          <Field label="Parent Section">
            <Select value={subParent} onChange={(e) => setSubParent(e.target.value)}>
              {DIRECTORY_CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Sub-Section Name (English)" required>
            <Input
              placeholder="e.g. Garments, Footwear, Tailoring"
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              required
            />
          </Field>

          <Field label="Sub-Section Name (Malayalam)">
            <Input
              placeholder="ഉദാ: ഗാർമെന്റ്സ്"
              value={subNameMl}
              onChange={(e) => setSubNameMl(e.target.value)}
            />
          </Field>

          <Field label="Icon / Emoji">
            <Input
              value={subEmoji}
              onChange={(e) => setSubEmoji(e.target.value)}
              maxLength={8}
            />
          </Field>

          {subError ? <Alert kind="error">{subError}</Alert> : null}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setSubModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={subSaving}>
              Add Sub-Section
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
