"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
  type ChangeEvent,
  type FormEvent,
} from "react";

import { Modal } from "@/components/Modal";
import {
  Alert,
  Button,
  CallButton,
  EmptyState,
  Field,
  Input,
  Select,
  Spinner,
  Textarea,
} from "@/components/ui";
import type { DirectoryCategory } from "@/db/schema";
import { ClientApiError, apiFetch, clearAdminToken } from "@/lib/client";
import {
  DIRECTORY_CATEGORIES,
  SERVICE_TYPES,
  getDirectoryCategory,
  getServiceType,
  isGlobalDirectoryCategory,
} from "@/lib/directory";
import type { DirectoryListingDTO, TownDTO } from "@/lib/types";
import { displayPhone } from "@/lib/utils";

type ListingWithOrder = DirectoryListingDTO & {
  sortOrder?: number | null;
  displayOrder?: number | null;
  position?: number | null;
  photoUrl?: string | null;
  mapUrl?: string | null;
};

export type ScheduledPopupConfig = {
  enabled: boolean;
  title: string;
  message: string;
  photoUrl: string;
  seconds: number;
  startAt: string;
  endAt: string;
  updatedAt: string;
};

type FormState = {
  townId: string;
  category: DirectoryCategory;
  serviceType: string;
  name: string;
  address: string;
  phone: string;
  notes: string;
  photoUrl: string;
  mapUrl: string;
  sortOrder: string;
  isActive: boolean;
};

const POPUP_STORAGE_KEY = "nattuvandi_promo_popup_v2";

const emptyForm = (defaultTownId: string, nextOrder = 1): FormState => ({
  townId: defaultTownId,
  category: "shop",
  serviceType: "workshop",
  name: "",
  address: "",
  phone: "",
  notes: "",
  photoUrl: "",
  mapUrl: "",
  sortOrder: String(nextOrder),
  isActive: true,
});

function toDatetimeLocalValue(isoOrLocal?: string): string {
  if (!isoOrLocal) return "";
  const d = new Date(isoOrLocal);
  if (Number.isNaN(d.getTime())) return isoOrLocal.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parsePopupFromNotes(notes?: string | null): ScheduledPopupConfig | null {
  if (!notes) return null;
  const match = notes.match(/\[POPUP:([\s\S]*?)\]/i);
  if (!match?.[1]) return null;
  try {
    const parsed = JSON.parse(match[1]) as Partial<ScheduledPopupConfig>;
    const secs =
      typeof parsed.seconds === "number" && Number.isFinite(parsed.seconds)
        ? Math.min(Math.max(Math.round(parsed.seconds), 1), 60)
        : 5;
    return {
      enabled: Boolean(parsed.enabled),
      title: String(parsed.title ?? ""),
      message: String(parsed.message ?? ""),
      photoUrl: String(parsed.photoUrl ?? ""),
      seconds: secs,
      startAt: String(parsed.startAt ?? ""),
      endAt: String(parsed.endAt ?? ""),
      updatedAt: String(parsed.updatedAt ?? ""),
    };
  } catch {
    return null;
  }
}

function buildPopupNotesPayload(cfg: ScheduledPopupConfig): string {
  return `[POPUP:${JSON.stringify(cfg)}]`;
}

function getItemOrder(item: ListingWithOrder, fallbackIndex: number): number {
  const raw = item.sortOrder ?? item.displayOrder ?? item.position;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  return fallbackIndex + 1;
}

function parseMediaFromListing(item: ListingWithOrder): {
  photoUrl: string;
  mapUrl: string;
  cleanNotes: string;
} {
  const rawNotes = item.notes ?? "";
  let extractedPhoto = item.photoUrl ?? "";
  let extractedMap = item.mapUrl ?? "";

  const photoMatch = rawNotes.match(/\[PHOTO:([^\]]+)\]/i);
  if (!extractedPhoto && photoMatch?.[1]) {
    extractedPhoto = photoMatch[1].trim();
  }

  const mapMatch = rawNotes.match(/\[MAP:([^\]]+)\]/i);
  if (!extractedMap && mapMatch?.[1]) {
    extractedMap = mapMatch[1].trim();
  }

  const cleanNotes = rawNotes
    .replace(/\[PHOTO:[^\]]+\]/gi, "")
    .replace(/\[MAP:[^\]]+\]/gi, "")
    .replace(/\[POPUP:[\s\S]*?\]/gi, "")
    .trim();

  return {
    photoUrl: extractedPhoto,
    mapUrl: extractedMap,
    cleanNotes,
  };
}

function buildNotesWithMedia(
  cleanNotes: string,
  photoUrl: string,
  mapUrl: string,
  subCategory = "",
): string {
  const parts: string[] = [];
  if (cleanNotes.trim()) parts.push(cleanNotes.trim());
  if (subCategory.trim()) parts.push(`[SUB:${subCategory.trim()}]`);
  if (photoUrl.trim()) parts.push(`[PHOTO:${photoUrl.trim()}]`);
  if (mapUrl.trim()) parts.push(`[MAP:${mapUrl.trim()}]`);
  return parts.join(" ");
}

function getGoogleMapsHref(item: ListingWithOrder, explicitMapUrl: string): string {
  const trimmed = explicitMapUrl.trim();
  if (trimmed) {
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  }
  const query = [item.name, item.address, item.townName, "Kerala"]
    .filter(Boolean)
    .join(", ");
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}

function getLast9Digits(phone: unknown): string {
  try {
    const digits = String(phone ?? "").replace(/\D/g, "");
    return digits.length >= 9 ? digits.slice(-9) : "";
  } catch {
    return "";
  }
}

function getAdminMatchScore(item: ListingWithOrder, q: string): number {
  const name = String(item.name ?? "").toLowerCase();
  const address = String(item.address ?? "").toLowerCase();
  const town = String(item.townName ?? "").toLowerCase();
  const phone = String(item.phone ?? "").toLowerCase();
  const st = getServiceType(item.serviceType);
  const stName = String(st?.name ?? "").toLowerCase();
  const stMl = String(st?.malayalam ?? "").toLowerCase();

  if (name.startsWith(q)) return 0;

  const nameWords = name.split(/[\s,.-]+/);
  if (nameWords.some((w) => w.startsWith(q))) return 1;

  if (name.includes(q)) return 2;

  if (
    town.startsWith(q) ||
    address.startsWith(q) ||
    stName.startsWith(q) ||
    stMl.startsWith(q)
  ) {
    return 3;
  }

  if (
    address.includes(q) ||
    phone.includes(q) ||
    town.includes(q) ||
    stName.includes(q) ||
    stMl.includes(q)
  ) {
    return 4;
  }

  return -1;
}

export function ListingManager({
  onSessionExpired,
  subAdminOnly = false,
}: {
  onSessionExpired?: (err?: ClientApiError) => void;
  subAdminOnly?: boolean;
}) : any {
  const [listings, setListings] = useState<ListingWithOrder[] | null>(null);
  const [towns, setTowns] = useState<TownDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [scopeFilter, setScopeFilter] = useState<string>("all");
  const [catFilter, setCatFilter] = useState<DirectoryCategory | "all">("all");
  const [serviceFilter, setServiceFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "approved" | "pending">("all");
  const [repeatsOnly, setRepeatsOnly] = useState(false);
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const [openAddEnabled, setOpenAddEnabled] = useState<boolean | null>(null);
  const [togglingOpenAdd, setTogglingOpenAdd] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [editing, setEditing] = useState<ListingWithOrder | "new" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm(""));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [orderDrafts, setOrderDrafts] = useState<Record<number, string>>({});

  // Scheduled Popup Modal State
  const [popupModalOpen, setPopupModalOpen] = useState(false);
  const [popupListingId, setPopupListingId] = useState<number | null>(null);
  const [popupSaving, setPopupSaving] = useState(false);
  const [popupError, setPopupError] = useState<string | null>(null);
  const [popupForm, setPopupForm] = useState<{
    enabled: boolean;
    title: string;
    message: string;
    photoUrl: string;
    seconds: string;
    startAt: string;
    endAt: string;
  }>({
    enabled: false,
    title: "",
    message: "",
    photoUrl: "",
    seconds: "5",
    startAt: "",
    endAt: "",
  });

  // Photo preview modal state
  const [viewingPhoto, setViewingPhoto] = useState<{
    title: string;
    subtitle: string;
    photoUrl: string;
    mapHref: string;
  } | null>(null);

  const syncOrders = useCallback((items: ListingWithOrder[]) => {
    const drafts: Record<number, string> = {};
    items.forEach((item, index) => {
      drafts[item.id] = String(getItemOrder(item, index));
    });
    setOrderDrafts(drafts);
  }, []);

  const hydratePopupState = useCallback((items: ListingWithOrder[]) => {
    const holder = items.find((item) => Boolean(parsePopupFromNotes(item.notes)));
    if (holder) {
      const parsed = parsePopupFromNotes(holder.notes);
      if (parsed) {
        setPopupListingId(holder.id);
        setPopupForm({
          enabled: parsed.enabled,
          title: parsed.title,
          message: parsed.message,
          photoUrl: parsed.photoUrl,
          seconds: String(parsed.seconds || 5),
          startAt: toDatetimeLocalValue(parsed.startAt),
          endAt: toDatetimeLocalValue(parsed.endAt),
        });
        return;
      }
    }
    setPopupListingId(null);
  }, []);

  const load = useCallback(async () => {
    try {
      const [listingRes, townRes] = await Promise.all([
        apiFetch<{ listings: ListingWithOrder[] }>("/api/admin/listings"),
        apiFetch<{ towns: TownDTO[] }>("/api/admin/towns"),
      ]);
      const rawListings = Array.isArray(listingRes?.listings) ? listingRes.listings : [];
      const sorted = [...rawListings].sort((a, b) => {
        const ao = a.sortOrder ?? a.displayOrder ?? a.position ?? Number.MAX_SAFE_INTEGER;
        const bo = b.sortOrder ?? b.displayOrder ?? b.position ?? Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        return a.id - b.id;
      });
      setListings(sorted);
      syncOrders(sorted);
      hydratePopupState(sorted);
      setTowns(Array.isArray(townRes?.towns) ? townRes.towns : []);
      setError(null);
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not load directory listings");
    }
  }, [onSessionExpired, syncOrders, hydratePopupState]);

  useEffect(() => {
    void load();
    void fetch("/api/open-add")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.enabled === "boolean") setOpenAddEnabled(d.enabled);
      })
      .catch(() => null);
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const regularListings = useMemo(
    () => (listings ?? []).filter((item) => !parsePopupFromNotes(item.notes)),
    [listings],
  );

  const last9CountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of regularListings) {
      const k = getLast9Digits(item.phone);
      if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return counts;
  }, [regularListings]);

  const repeatCount = useMemo(
    () =>
      regularListings.filter((item) => {
        const k = getLast9Digits(item.phone);
        return k ? (last9CountMap.get(k) ?? 0) > 1 : false;
      }).length,
    [regularListings, last9CountMap],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = regularListings.filter((item) => {
      if (scopeFilter === "global" && !item.isGlobal) return false;
      if (
        scopeFilter !== "all" &&
        scopeFilter !== "global" &&
        String(item.townId) !== scopeFilter
      ) {
        return false;
      }
      if (catFilter !== "all" && item.category !== catFilter) return false;
      if (statusFilter === "approved" && !item.isActive) return false;
      if (statusFilter === "pending" && item.isActive) return false;
      if (repeatsOnly) {
        const k = getLast9Digits(item.phone);
        if (!k || (last9CountMap.get(k) ?? 0) <= 1) return false;
      }
      if (
        catFilter === "service" &&
        serviceFilter !== "all" &&
        (item.serviceType || "other") !== serviceFilter
      ) {
        return false;
      }
      return true;
    });

    if (!q) return filtered;

    const scored = filtered
      .map((item, originalIndex) => ({
        item,
        originalIndex,
        score: getAdminMatchScore(item, q),
      }))
      .filter((entry) => entry.score !== -1);

    scored.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.originalIndex - b.originalIndex;
    });

    return scored.map((entry) => entry.item);
  }, [regularListings, scopeFilter, catFilter, serviceFilter, search, statusFilter, repeatsOnly, last9CountMap]);

  function openNew(presetCategory?: DirectoryCategory) {
    const defaultTown =
      scopeFilter !== "all" && scopeFilter !== "global"
        ? scopeFilter
        : towns[0]
          ? String(towns[0].id)
          : "";
    const nextOrder = regularListings.length + 1;
    setForm({
      ...emptyForm(defaultTown, nextOrder),
      category: presetCategory ?? (catFilter === "all" ? "shop" : catFilter),
      serviceType: serviceFilter !== "all" ? serviceFilter : "workshop",
    });
    setFormError(null);
    setEditing("new");
  }

  function openEdit(item: ListingWithOrder, index?: number) {
    if (subAdminOnly) return;
    const media = parseMediaFromListing(item);
    setForm({
      townId: item.townId ? String(item.townId) : towns[0] ? String(towns[0].id) : "",
      category: item.category,
      serviceType: item.serviceType ?? "workshop",
      name: item.name,
      address: item.address,
      phone: item.phone,
      notes: media.cleanNotes,
      photoUrl: media.photoUrl,
      mapUrl: media.mapUrl,
      sortOrder: String(getItemOrder(item, index ?? 0)),
      isActive: item.isActive,
    });
    setFormError(null);
    setEditing(item);
  }

  function readImageFile(
    e: ChangeEvent<HTMLInputElement>,
    onLoaded: (dataUrl: string) => void,
    setErr: (msg: string | null) => void,
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErr("Please select a valid image file (JPG, PNG, WebP).");
      return;
    }
    if (file.size > 1_500_000) {
      setErr("Image is too large (max ~1.5 MB). Please choose a smaller file or paste a link.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onLoaded(reader.result);
        setErr(null);
      }
    };
    reader.readAsDataURL(file);
  }

  function handlePhotoFileChange(e: ChangeEvent<HTMLInputElement>) {
    readImageFile(
      e,
      (dataUrl) => setForm((prev) => ({ ...prev, photoUrl: dataUrl })),
      setFormError,
    );
  }

  function handlePopupPhotoFileChange(e: ChangeEvent<HTMLInputElement>) {
    readImageFile(
      e,
      (dataUrl) => setPopupForm((prev) => ({ ...prev, photoUrl: dataUrl })),
      setPopupError,
    );
  }

  async function saveScheduledPopup(e: FormEvent) {
    e.preventDefault();
    if (subAdminOnly) return;
    setPopupError(null);

    const secs = Number(popupForm.seconds);
    if (!Number.isFinite(secs) || secs < 1 || secs > 60) {
      setPopupError("Please enter display duration between 1 and 60 seconds.");
      return;
    }

    if (popupForm.startAt && popupForm.endAt) {
      const sTime = new Date(popupForm.startAt).getTime();
      const eTime = new Date(popupForm.endAt).getTime();
      if (!Number.isNaN(sTime) && !Number.isNaN(eTime) && eTime <= sTime) {
        setPopupError("End Date & Time must be after Start Date & Time.");
        return;
      }
    }

    const config: ScheduledPopupConfig = {
      enabled: popupForm.enabled,
      title: popupForm.title.trim(),
      message: popupForm.message.trim(),
      photoUrl: popupForm.photoUrl.trim(),
      seconds: Math.round(secs),
      startAt: popupForm.startAt ? new Date(popupForm.startAt).toISOString() : "",
      endAt: popupForm.endAt ? new Date(popupForm.endAt).toISOString() : "",
      updatedAt: new Date().toISOString(),
    };

    setPopupSaving(true);
    try {
      try {
        window.localStorage.setItem(POPUP_STORAGE_KEY, JSON.stringify(config));
      } catch {
        // Ignore localStorage restrictions
      }

      const defaultTownId = towns[0]?.id ?? null;
      const payload = {
        townId: defaultTownId,
        category: "emergency" as DirectoryCategory,
        serviceType: null,
        name: "System Promo Popup Config",
        address: "Auto-managed announcement configuration",
        phone: "0000000000",
        notes: buildPopupNotesPayload(config),
        isActive: false,
      };

      if (popupListingId !== null) {
        await apiFetch(`/api/admin/listings/${popupListingId}`, {
          method: "PATCH",
          json: payload,
        });
      } else {
        await apiFetch("/api/admin/listings", {
          method: "POST",
          json: payload,
        });
      }

      setNotice(
        config.enabled
          ? `Saved scheduled popup (${config.seconds}s). Online customers will see it within the scheduled date & time.`
          : "Saved popup settings (currently turned OFF).",
      );
      setPopupModalOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401 && onSessionExpired) {
        onSessionExpired(err);
        return;
      }
      setPopupError(err instanceof Error ? err.message : "Could not save popup settings");
    } finally {
      setPopupSaving(false);
    }
  }

  const formIsGlobal = isGlobalDirectoryCategory(form.category);

  async function persistOrder(updatedList: ListingWithOrder[], targetId: number, message: string) {
    if (subAdminOnly) return;
    const normalized = updatedList.map((item, idx) => ({
      ...item,
      sortOrder: idx + 1,
      displayOrder: idx + 1,
    }));
    setListings(normalized);
    syncOrders(normalized);
    setBusyId(targetId);
    setError(null);

    try {
      await Promise.all(
        normalized.map((item, idx) =>
          apiFetch(`/api/admin/listings/${item.id}`, {
            method: "PATCH",
            json: {
              sortOrder: idx + 1,
              displayOrder: idx + 1,
            },
          }).catch(() => null),
        ),
      );
      setNotice(message);
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401 && onSessionExpired) {
        onSessionExpired(err);
        return;
      }
      setError(err instanceof Error ? err.message : "Could not save new order");
    } finally {
      setBusyId(null);
    }
  }

  async function moveRow(indexInVisible: number, direction: "up" | "down") {
    if (subAdminOnly) return;
    const currentItem = visible[indexInVisible];
    const swapItem = visible[direction === "up" ? indexInVisible - 1 : indexInVisible + 1];
    if (!currentItem || !swapItem) return;

    const next = [...regularListings];
    const fromIdx = next.findIndex((x) => x.id === currentItem.id);
    const toIdx = next.findIndex((x) => x.id === swapItem.id);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    await persistOrder(
      next,
      currentItem.id,
      `Moved "${currentItem.name}" ${direction === "up" ? "up" : "down"}.`,
    );
  }

  async function applyCustomOrder(item: ListingWithOrder) {
    if (subAdminOnly) return;
    const rawVal = Number(orderDrafts[item.id]);
    if (!Number.isFinite(rawVal) || rawVal < 1) {
      setError("Please enter a valid order number (1 or higher).");
      return;
    }

    const next = [...regularListings];
    const currentIndex = next.findIndex((x) => x.id === item.id);
    if (currentIndex === -1) return;

    const [moved] = next.splice(currentIndex, 1);
    const targetIndex = Math.min(Math.max(Math.round(rawVal) - 1, 0), next.length);
    next.splice(targetIndex, 0, moved);

    await persistOrder(
      next,
      item.id,
      `Set "${item.name}" to position #${targetIndex + 1}.`,
    );
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault();
    if (!formIsGlobal && !form.townId) {
      setFormError("Shops must be assigned to a specific town / village.");
      return;
    }
    if (!form.name.trim() || !form.phone.trim() || !form.address.trim()) {
      setFormError("Name, phone number, and address are required.");
      return;
    }

    setSaving(true);
    setFormError(null);
    const parsedOrder = Number(form.sortOrder);
    const mergedNotes = buildNotesWithMedia(
      form.notes,
      form.photoUrl,
      form.mapUrl,
      form.category === "shop" ? form.serviceType : "",
    );

    try {
      const payload = {
        townId: formIsGlobal ? null : Number(form.townId),
        category: form.category,
        serviceType: form.category === "service" ? form.serviceType : null,
        name: form.name.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        notes: mergedNotes,
        photoUrl: form.photoUrl.trim() || null,
        mapUrl: form.mapUrl.trim() || null,
        isActive: false ? true : form.isActive,
        ...(Number.isFinite(parsedOrder) && parsedOrder >= 1
          ? { sortOrder: Math.round(parsedOrder), displayOrder: Math.round(parsedOrder) }
          : {}),
      };

      if (editing === "new") {
        await apiFetch("/api/admin/listings", { method: "POST", json: payload });
        setNotice(
          formIsGlobal
            ? `Added "${form.name.trim()}" globally across ALL towns & villages.`
            : `Added "${form.name.trim()}" under that town.`,
        );
      } else if (editing && true) {
        await apiFetch(`/api/admin/listings/${editing.id}`, {
          method: "PATCH",
          json: payload,
        });
        setNotice(`Saved changes for "${form.name.trim()}".`);
      }
      setEditing(null);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401 && onSessionExpired) {
        onSessionExpired(err);
        return;
      }
      setFormError(err instanceof Error ? err.message : "Could not save listing");
    } finally {
      setSaving(false);
    }

  async function toggleActive(item: ListingWithOrder) {
    if (subAdminOnly) return;
    setBusyId(item.id);
    try {
      await apiFetch(`/api/admin/listings/${item.id}`, {
        method: "PATCH",
        json: { isActive: !item.isActive },
      });
      setNotice(`${item.name} is now ${item.isActive ? "hidden" : "active"}.`);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        if (onSessionExpired) onSessionExpired(err);
        else clearAdminToken();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not update listing");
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
      setNotice(updated ? "Public Open Add is now ON." : "Public Open Add is now STOPPED.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update Open Add setting");
    } finally {
      setTogglingOpenAdd(false);
    }
  }

  async function remove(item: ListingWithOrder) {
    if (subAdminOnly) return;
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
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

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Directory &amp; Services
          </h2>
          <p className="text-xs text-slate-500">
            {listings
              ? `${regularListings.length} total · 🌐 ${regularListings.filter((l) => l.isGlobal).length} common · 📍 ${regularListings.filter((l) => !l.isGlobal).length} town-specific`
              : "Loading…"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {true ? (
            <Button
              variant="outline"
              onClick={() => {
                setPopupError(null);
                setPopupModalOpen(true);
              }}
            >
              📢 Promo / Ad Popup
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => openNew("service")}>
            🛠️ Add Service
          </Button>
          <Button onClick={() => openNew()}>＋ Add Listing</Button>
        </div>
      </div>

      <div className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900 ring-1 ring-sky-200">
        <strong>🌐 Global (Common to ALL towns):</strong> Govt Offices, Schools, Emergency Numbers, Hospitals, Hotels &amp; Services.{" "}
        <strong>📍 Town-Specific:</strong> Shops &amp; Vehicles (നാട്ടുവണ്ടി).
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

      {/* Pending Approval Highlight Box */}
      {(() => {
        const pendingItems = regularListings.filter((item) => !item.isActive);
        if (listings === null || pendingItems.length === 0) return null;
        const townNameById = new Map(towns.map((t) => [t.id, t.name]));

        return (
          <div className="mt-4 rounded-2xl border-2 border-amber-300 bg-amber-50/90 p-3.5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-extrabold text-amber-950">
                  ⏳ Pending Approval ({pendingItems.length})
                </p>
                <p className="text-xs text-amber-800">
                  പുതിയതായി ചേർത്ത നമ്പറുകൾ. Approve ചെയ്താൽ ലൈവ് ഡയറക്ടറിയിൽ കാണും; വേണ്ടാത്തവ Remove ചെയ്യാം.
                </p>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {pendingItems.map((item) => {
                const townLabel = item.townId ? townNameById.get(item.townId) : null;
                return (
                  <div
                    key={`pending-${item.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-slate-900">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-600">
                        📞 {item.phone} · {item.category}
                        {townLabel ? ` · 📍 ${townLabel}` : item.isGlobal ? " · 🌐 All Towns" : ""}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {true ? (
                        <Button
                          size="sm"
                          variant="success"
                          loading={busyId === item.id}
                          onClick={() => void toggleActive(item)}
                        >
                          ✅ Approve
                        </Button>
                      ) : null}
                      {true ? (
                        <Button
                          size="sm"
                          variant="danger"
                          loading={busyId === item.id}
                          onClick={() => void remove(item)}
                        >
                          🗑️ Remove
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Simple Total Numbers + Section Menu + Stop Open Add */}
      <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSectionMenuOpen((o) => !o)}
            className="flex items-center gap-3 rounded-xl bg-white px-4 py-2.5 text-left shadow-sm ring-1 ring-slate-200 hover:bg-emerald-50/60"
          >
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Total Numbers — Click to open Section Menu
              </div>
              <div className="text-xl font-black text-slate-900">
                {regularListings.length} <span className="text-xs font-semibold text-emerald-700">({sectionMenuOpen ? "Hide Sections ▲" : "Open Sections ▼"})</span>
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={togglingOpenAdd}
            onClick={() => void toggleOpenAdd()}
            className={`rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${openAddEnabled === false ? "bg-rose-700 text-white hover:bg-rose-800" : "bg-amber-100 text-amber-950 ring-1 ring-amber-300 hover:bg-amber-200"}`}
          >
            {togglingOpenAdd
              ? "Updating…"
              : openAddEnabled === false
                ? "⛔ Open Add Stopped (Click to Allow)"
                : "🛑 Stop Open Add"}
          </button>
        </div>

        {sectionMenuOpen ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                setCatFilter("all");
                setSectionMenuOpen(false);
              }}
              className={`rounded-xl border px-3 py-2 text-left text-xs font-bold ${catFilter === "all" ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-800 hover:bg-slate-100"}`}
            >
              <div>All Sections</div>
              <div className="mt-0.5 text-sm font-black">{regularListings.length}</div>
            </button>
            {DIRECTORY_CATEGORIES.map((c) => {
              const cnt = regularListings.filter((item) => item.category === c.slug).length;
              const active = catFilter === c.slug;
              return (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => {
                    setCatFilter(c.slug);
                    setServiceFilter("all");
                    setSectionMenuOpen(false);
                  }}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-bold ${active ? "border-emerald-700 bg-emerald-700 text-white" : "border-slate-200 bg-white text-slate-800 hover:bg-emerald-50"}`}
                >
                  <div>{c.emoji} {c.name}</div>
                  <div className="mt-0.5 text-sm font-black">{cnt}</div>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Filters */}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
          aria-label="Filter by scope or town"
        >
          <option value="all">All Locations (Global + Towns)</option>
          <option value="global">🌐 Global / Common Across All Towns</option>
          {towns.map((t) => (
            <option key={t.id} value={String(t.id)}>
              📍 {t.name} ({t.nameMl})
            </option>
          ))}
        </Select>

        <Select
          value={catFilter}
          onChange={(e) => {
            setCatFilter(e.target.value as DirectoryCategory | "all");
            setServiceFilter("all");
          }}
          aria-label="Filter by category"
        >
          <option value="all">All Categories</option>
          {DIRECTORY_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.emoji} {c.name} ({c.scope === "global" ? "Global" : "Town"})
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${statusFilter === "all" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
            >
              📋 All ({regularListings.length})
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter("approved")}
          className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${statusFilter === "approved" ? "bg-emerald-700 text-white" : "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200 hover:bg-emerald-100"}`}
            >
              ✅ Approved ({regularListings.filter((l) => l.isActive).length})
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter("pending")}
          className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${statusFilter === "pending" ? "bg-amber-600 text-white" : "bg-amber-50 text-amber-950 ring-1 ring-amber-300 hover:bg-amber-100"}`}
            >
              🟡 Pending ({regularListings.filter((l) => !l.isActive).length})
        </button>
        <button
          type="button"
          onClick={() => setRepeatsOnly((v) => !v)}
          className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${repeatsOnly ? "bg-rose-700 text-white" : "bg-rose-50 text-rose-900 ring-1 ring-rose-200 hover:bg-rose-100"}`}
        >
          🔁 Repeats ({repeatCount})
        </button>
      </div>

      {catFilter === "service" ? (
        <div className="mt-2">
          <Select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            aria-label="Filter by service type"
          >
            <option value="all">All Service Types</option>
            {SERVICE_TYPES.map((st) => (
              <option key={st.slug} value={st.slug}>
                {st.emoji} {st.name} ({st.malayalam})
              </option>
            ))}
          </Select>
        </div>
      ) : null}

      <div className="mt-2 flex items-center gap-2">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Type 2–3 letters to find establishments fast…"
        />
        {search ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setSearch("")}
          >
            Clear
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="mt-3 space-y-2">
          <Alert kind="error">{error}</Alert>
          <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
            Retry Loading
          </Button>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
        {listings === null ? (
          <div className="flex justify-center py-10 text-slate-400">
            <Spinner />
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            emoji="📒"
            title="No directory or service listings found"
            text="Add a Global entry (Services, Govt, School, Emergency, Hospital, Hotel) or a Town-specific Shop."
            action={<Button onClick={() => openNew()}>Add Listing</Button>}
          />
        ) : (
          visible.map((item, idx) => {
            const cat = getDirectoryCategory(item.category);
            const st =
              item.category === "service"
                ? getServiceType(item.serviceType)
                : undefined;
            const media = parseMediaFromListing(item);
            const mapsHref = getGoogleMapsHref(item, media.mapUrl);
            const l9 = getLast9Digits(item.phone);
            const isRepeat9 = Boolean(l9 && (last9CountMap.get(l9) ?? 0) > 1);

            const alternatingRowClass =
              idx % 2 === 0
                ? "bg-white border-slate-200"
                : "bg-sky-100 border-sky-200";

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 shadow-sm transition ${alternatingRowClass}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-900 px-2 text-xs font-extrabold text-white">
                      #{idx + 1}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                        cat?.badgeClass ??
                        "bg-slate-100 text-slate-700 ring-slate-200"
                      }`}
                    >
                      {cat?.emoji} {cat?.name}
                    </span>

                    {st ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${st.badgeClass}`}
                      >
                        {st.emoji} {st.name}
                      </span>
                    ) : null}

                    {item.isGlobal ? (
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 ring-1 ring-sky-200">
                        🌐 Global (All Towns)
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                        📍 {item.townName}
                      </span>
                    )}

                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        item.isActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {item.isActive ? "Active" : "Hidden"}
                    </span>
                  </div>

                  {true ? (
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={idx === 0 || busyId === item.id}
                        onClick={() => void moveRow(idx, "up")}
                        aria-label={`Move ${item.name} up`}
                      >
                        ▲
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={idx === visible.length - 1 || busyId === item.id}
                        onClick={() => void moveRow(idx, "down")}
                        aria-label={`Move ${item.name} down`}
                      >
                        ▼
                      </Button>
                      <input
                        type="number"
                        min={1}
                        value={orderDrafts[item.id] ?? String(idx + 1)}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        aria-label={`Order number for ${item.name}`}
                        className="h-8 w-14 rounded-lg border border-slate-300 bg-white px-2 text-center text-xs font-bold text-slate-900"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        loading={busyId === item.id}
                        onClick={() => void applyCustomOrder(item)}
                      >
                        Order
                      </Button>
                    </div>
                  ) : null}
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    setExpandedId((prev) => (prev === item.id ? null : item.id))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setExpandedId((prev) => (prev === item.id ? null : item.id));
                    }
                  }}
                  className="mt-2 cursor-pointer rounded-xl p-1 -mx-1 hover:bg-black/5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-slate-900">{item.name}</h3>
                    <span className="font-mono text-xs font-extrabold text-slate-800">
                      📞 {displayPhone(item.phone)}
                    </span>
                  </div>
                  {expandedId === item.id ? (
                    <div className="mt-1.5 space-y-1 border-t border-slate-200/70 pt-1.5 text-xs text-slate-700">
                      <p>📍 {item.address}</p>
                      <p className="font-mono font-bold text-slate-900">
                        📱 Full Number: {item.phone}
                      </p>
                      {media.cleanNotes ? <p>📝 {media.cleanNotes}</p> : null}
                    </div>
                  ) : (
                    <p className="mt-0.5 text-xs text-slate-600">
                      {item.address} · <span className="underline">Click to view full details</span>
                    </p>
                  )}
                </div>

                {/* Photo & Google Maps Action Links */}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {media.photoUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        setViewingPhoto({
                          title: item.name,
                          subtitle: item.address,
                          photoUrl: media.photoUrl,
                          mapHref: mapsHref,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                    >
                      <span>🖼️</span>
                      <span>ഫോട്ടോ കാണുക (Photo)</span>
                    </button>
                  ) : null}

                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                  >
                    <span>🗺️</span>
                    <span>Google Map Route</span>
                  </a>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {true ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEdit(item, idx)}
                    >
                      ✏️ Edit
                    </Button>
                  ) : null}
                  {true ? (
                    <Button
                      size="sm"
                      variant={item.isActive ? "ghost" : "success"}
                      loading={busyId === item.id}
                      onClick={() => void toggleActive(item)}
                    >
                      {item.isActive ? "⏸ Hide" : "✅ Approve"}
                    </Button>
                  ) : null}
                  <CallButton
                    mobile={item.phone}
                    size="sm"
                    variant="ghost"
                    label="Call"
                  />
                  {true ? (
                    <Button
                      size="sm"
                      variant="danger"
                      className="ml-auto"
                      disabled={busyId === item.id}
                      onClick={() => void remove(item)}
                    >
                      Delete
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Scheduled Promo / New Service Popup Modal */}
      {true ? (
        <Modal
          open={popupModalOpen}
          title="📢 Online Promo / New Service Popup"
          onClose={() => setPopupModalOpen(false)}
        >
          <form onSubmit={saveScheduledPopup} className="space-y-4">
            <div className="rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900 ring-1 ring-sky-200">
              <strong>Online Customers Only:</strong> Shows when customers open the page online within your Start &amp; End Date/Time, then auto-closes after your chosen seconds. Offline customers will not see popups.
            </div>

            <label className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
              <input
                type="checkbox"
                checked={popupForm.enabled}
                onChange={(e) =>
                  setPopupForm((prev) => ({ ...prev, enabled: e.target.checked }))
                }
                className="h-5 w-5 accent-emerald-700"
              />
              <span className="text-sm font-semibold text-slate-800">
                Enable Popup for Online Customers
              </span>
            </label>

            <Field label="Heading / Title (ശീർഷകം)">
              <Input
                value={popupForm.title}
                onChange={(e) =>
                  setPopupForm((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="e.g. പുതിയ സർവീസ് ആരംഭിച്ചു / Special Offer"
              />
            </Field>

            <Field label="Notice / Letter / Details (അറിയിപ്പ് / വിവരങ്ങൾ)">
              <Textarea
                rows={3}
                value={popupForm.message}
                onChange={(e) =>
                  setPopupForm((prev) => ({ ...prev, message: e.target.value }))
                }
                placeholder="Type your announcement, new service details, or letter text…"
              />
            </Field>

            <Field
              label="Photo / Poster / Screenshot (ഫോട്ടോ ലിങ്ക് അല്ലെങ്കിൽ ഫയൽ ബ്രൗസ്)"
              hint="Paste an image/file URL or browse & select a small image file."
            >
              <div className="space-y-2">
                <Input
                  value={popupForm.photoUrl}
                  onChange={(e) =>
                    setPopupForm((prev) => ({ ...prev, photoUrl: e.target.value }))
                  }
                  placeholder="https://... or browse file below"
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePopupPhotoFileChange}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800"
                />
              </div>
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Start Date & Time (തുടങ്ങുന്ന തീയതി & സമയം)"
                hint="Leave empty for immediate start"
              >
                <Input
                  type="datetime-local"
                  value={popupForm.startAt}
                  onChange={(e) =>
                    setPopupForm((prev) => ({ ...prev, startAt: e.target.value }))
                  }
                />
              </Field>

              <Field
                label="End Date & Time (അവസാനിക്കുന്ന തീയതി & സമയം)"
                hint="Leave empty for no end time"
              >
                <Input
                  type="datetime-local"
                  value={popupForm.endAt}
                  onChange={(e) =>
                    setPopupForm((prev) => ({ ...prev, endAt: e.target.value }))
                  }
                />
              </Field>
            </div>

            <Field
              label="Auto-Close Duration in Seconds (എത്ര സെക്കൻഡ് നിൽക്കണം)"
              hint="Example: 2, 3, or 5 seconds"
              required
            >
              <Input
                type="number"
                min={1}
                max={60}
                value={popupForm.seconds}
                onChange={(e) =>
                  setPopupForm((prev) => ({ ...prev, seconds: e.target.value }))
                }
                required
              />
            </Field>

            {popupError ? <Alert kind="error">{popupError}</Alert> : null}

            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setPopupModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" loading={popupSaving}>
                Save Popup
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}

      {/* Add / Edit Modal */}
      <Modal
        open={editing !== null}
        title={
          editing === "new"
            ? form.category === "service"
              ? "Add Service Provider"
              : "Add Directory Listing / Phone"
            : form.category === "service"
              ? "Edit Service Provider"
              : "Edit Directory Listing"
        }
        onClose={() => setEditing(null)}
      >
        <form onSubmit={submitForm} className="space-y-4" noValidate>
          <Field label="Category" required>
            <Select
              value={form.category}
              onChange={(e) =>
                setForm({
                  ...form,
                  category: e.target.value as DirectoryCategory,
                })
              }
            >
              <optgroup label="🌐 Common Across ALL Towns (Global)">
                {DIRECTORY_CATEGORIES.filter((c) => c.scope === "global").map(
                  (c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.emoji} {c.name} ({c.malayalam})
                    </option>
                  ),
                )}
              </optgroup>
              <optgroup label="📍 Town / Village Specific">
                {DIRECTORY_CATEGORIES.filter((c) => c.scope === "town").map(
                  (c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.emoji} {c.name} ({c.malayalam})
                    </option>
                  ),
                )}
              </optgroup>
            </Select>
          </Field>

          {form.category === "service" ? (
            <Field label="Service Type · സേവന വിഭാഗം" required>
              <Select
                value={form.serviceType}
                onChange={(e) =>
                  setForm({ ...form, serviceType: e.target.value })
                }
                required
              >
                {SERVICE_TYPES.map((st) => (
                  <option key={st.slug} value={st.slug}>
                    {st.emoji} {st.name} ({st.malayalam})
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          {formIsGlobal ? (
            <div className="rounded-xl bg-sky-50 px-3 py-2.5 text-xs text-sky-900 ring-1 ring-sky-200">
              🌐 <strong>Common / Global Item:</strong> This entry will automatically appear across{" "}
              <strong>all towns &amp; villages</strong> regardless of which town the user selects.
            </div>
          ) : (
            <Field label="Town / Village (Required for Shops)" required>
              <Select
                value={form.townId}
                onChange={(e) => setForm({ ...form, townId: e.target.value })}
                required
              >
                <option value="">Select town / village</option>
                {towns.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    📍 {t.name} ({t.nameMl})
                  </option>
                ))}
              </Select>
            </Field>
          )}

          <Field
            label={
              form.category === "service"
                ? "Service Provider / Business Name"
                : "Establishment / Office Name"
            }
            required
          >
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={
          form.category === "service" ? "Service / Business Name" : "Establishment / Office Name"
        }
      />
{(form.category === "service" || form.category === "shop") ? (
  <Field
    label={
      form.category === "shop"
        ? "Shop Sub-Section · കടയുടെ ഉപവിഭാഗം (ബേക്കറി / ഗാർമെന്റ്സ് / ഹാർഡ്‌വെയർ / സ്റ്റേഷണറി)"
        : "Service Type · സേവന വിഭാഗം"
    }
    required
  >
    <Select
      value={form.serviceType}
      onChange={(e) => setForm({ ...form, serviceType: e.target.value })}
      required
    >
      {form.category === "shop" ? (
        <>
          <option value="bakery">🥐 ബേക്കറികൾ (Bakeries &amp; Coolbars)</option>
          <option value="garments">👕 ഗാർമെന്റ്സ് &amp; ടെക്സ്റ്റൈൽസ് (Garments)</option>
          <option value="hardware">🔩 ഹാർഡ്‌വെയർ ഷോപ്പുകൾ (Hardware)</option>
          <option value="stationery">✏️ സ്റ്റേഷണറി (Stationery &amp; Fancy)</option>
          <option value="supermarket">🛒 സൂപ്പർമാർക്കറ്റ് &amp; പലചരക്ക് (Supermarket)</option>
          <option value="medical">💊 മെഡിക്കൽ ഷോപ്പുകൾ (Medical)</option>
          <option value="other_shop">🏪 മറ്റു കടകൾ (Other Shops)</option>
        </>
      ) : (
        SERVICE_TYPES.map((st) => (
          <option key={st.slug} value={st.slug}>
            {st.emoji} {st.name} ({st.malayalam})
          </option>
        ))
      )}
    </Select>
  </Field>
) : null}
          </Field>

          <Field
            label="Phone Number"
            required
            hint="Supports 10-digit mobile, landline (04962690220), or emergency helpline (108, 112)"
          >
            <Input
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="e.g. 9846000000 or 04962690220"
              required
            />
          </Field>

          <Field label="Address / Service Area" required>
            <Textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="e.g. Main Road, Nandi Bazar / Covers all nearby towns"
              required
            />
          </Field>

          <Field
            label="Front View Photo Link / Upload (ഫോട്ടോ ലിങ്ക്)"
            hint="Paste an image URL (https://...) or choose a small photo file."
          >
            <div className="space-y-2">
              <Input
                type="url"
                value={form.photoUrl}
                onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
                placeholder="https://example.com/shop-front.jpg"
              />
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoFileChange}
                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800"
              />
            </div>
          </Field>

          <Field
            label="Google Maps / Direction Link (മാപ്പ് ലിങ്ക്)"
            hint="Optional: Paste Google Maps share/route link. If left empty, it auto-builds a route from Name & Address."
          >
            <Input
              type="url"
              value={form.mapUrl}
              onChange={(e) => setForm({ ...form, mapUrl: e.target.value })}
              placeholder="https://maps.google.com/?q=..."
            />
          </Field>

          <Field label="Notes / Timings">
            <Input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="e.g. Home visit available · 9:00 AM – 8:00 PM"
            />
          </Field>

          {true ? (
            <Field label="Display Order (1, 2, 3...)">
              <Input
                type="number"
                min={1}
                value={form.sortOrder}
                onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                placeholder="1"
              />
            </Field>
          ) : null}

          {true ? (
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
                  Visible to all users in the app.
                </span>
              </span>
            </label>
          ) : null}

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
              {editing === "new" ? "Add Listing" : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Photo Viewer Modal */}
      <Modal
        open={viewingPhoto !== null}
        title={viewingPhoto?.title ?? "Photo Preview"}
        onClose={() => setViewingPhoto(null)}
      >
        {viewingPhoto ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-600">{viewingPhoto.subtitle}</p>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={viewingPhoto.photoUrl}
                alt={viewingPhoto.title}
                className="max-h-96 w-full object-contain"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <a
                href={viewingPhoto.mapHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"
              >
                <span>🗺️</span>
                <span>Google Map Route തുറക്കുക</span>
              </a>
              <Button
                type="button"
                variant="outline"
                onClick={() => setViewingPhoto(null)}
              >
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
}
