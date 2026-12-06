"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

import { AppShell, Button, Input } from "@/components/ui";
import { CATEGORIES } from "@/lib/categories";
import {
  DIRECTORY_SECTIONS,
  getSubCategoriesForCategory,
  type SubCategoryMeta,
} from "@/lib/directory";

type TownItem = {
  id: number;
  name: string;
  nameMl?: string | null;
  slug: string;
};

function AddNumberContent() {
  const searchParams = useSearchParams();

  const initialSection = searchParams.get("section") ?? "shops";
  const initialSub = searchParams.get("sub") ?? "";
  const initialCategory = searchParams.get("category") ?? "auto";
  const initialTown = searchParams.get("town") ?? "";
  const initialType = searchParams.get("type") ?? "";

  const [entryMode, setEntryMode] = useState<"directory" | "vehicle">(
    initialType === "vehicle" || Boolean(searchParams.get("category"))
      ? "vehicle"
      : "directory",
  );

  const [towns, setTowns] = useState<TownItem[]>([]);
  const [townId, setTownId] = useState<string>("");

  // Directory fields
  const [sectionSlug, setSectionSlug] = useState<string>(initialSection);
  const [subCategory, setSubCategory] = useState<string>(initialSub);
  const [name, setName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [isGlobal, setIsGlobal] = useState<boolean>(false);

  // Vehicle fields
  const [vehicleCategory, setVehicleCategory] = useState<string>(initialCategory);
  const [vehicleNumber, setVehicleNumber] = useState<string>("");
  const [vehicleNotes, setVehicleNotes] = useState<string>("Day & night service");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/towns")
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const list: TownItem[] = Array.isArray(data?.towns)
          ? data.towns
          : Array.isArray(data)
            ? data
            : [];
        setTowns(list);
        if (list.length > 0) {
          const matched = initialTown
            ? list.find(
                (t) =>
                  t.slug.toLowerCase() === initialTown.toLowerCase() ||
                  t.name.toLowerCase() === initialTown.toLowerCase(),
              )
            : null;
          setTownId(String(matched ? matched.id : list[0].id));
        }
      })
      .catch(() => {
        // Ignore town load error
      });
    return () => {
      active = false;
    };
  }, [initialTown]);

  const activeSection =
    DIRECTORY_SECTIONS.find((s) => s.slug === sectionSlug) ?? DIRECTORY_SECTIONS[0];
  const resolvedCategory = activeSection?.categories?.[0] ?? "shop";
  const availableSubs: SubCategoryMeta[] = getSubCategoriesForCategory(
    resolvedCategory,
    [],
  );

  useEffect(() => {
    if (initialSub) {
      setSubCategory(initialSub);
    } else if (availableSubs.length > 0 && !subCategory) {
      setSubCategory(availableSubs[0].slug);
    }
  }, [sectionSlug, initialSub]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!name.trim() || !phone.trim()) {
      setErrorMsg("പേരും മൊബൈൽ നമ്പറും നിർബന്ധമാണ്.");
      return;
    }

    setSubmitting(true);
    try {
      if (entryMode === "vehicle") {
        const res = await fetch("/api/drivers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            mobile: phone.trim(),
            vehicleCategory,
            vehicleNumber: vehicleNumber.trim() || "KL-00-XX-0000",
            vehicleNotes: vehicleNotes.trim() || "Available",
            townId: townId ? Number(townId) : null,
            isActive: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || "വാഹന നമ്പർ ചേർക്കാൻ കഴിഞ്ഞില്ല.");
        }
        setSuccessMsg("വാഹന നമ്പർ വിജയകരമായി ചേർത്തു!");
      } else {
        const finalNotes = [
          subCategory ? `[SUB:${subCategory}]` : "",
          notes.trim(),
        ]
          .filter(Boolean)
          .join(" ")
          .trim();

        const res = await fetch("/api/directory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            phone: phone.trim(),
            category: resolvedCategory,
            address: address.trim() || "Nandi Bazar",
            notes: finalNotes || undefined,
            townId: isGlobal ? null : townId ? Number(townId) : null,
            isGlobal,
            isActive: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok && !data?.id && !data?.listing) {
          throw new Error(data?.error || "നമ്പർ ചേർക്കാൻ കഴിഞ്ഞില്ല.");
        }
        setErrorMsg(null);
        setSuccessMsg("നമ്പർ സബ്മിറ്റ് ചെയ്തു! അഡ്മിൻ അപ്രൂവ് ചെയ്ത ശേഷം ഡയറക്ടറിയിൽ ദൃശ്യമാകും.");
      }

      setName("");
      setPhone("");
      setAddress("");
      setNotes("");
      setVehicleNumber("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "നമ്പർ ചേർക്കുന്നതിൽ പിശക് സംഭവിച്ചു.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const backHref =
    entryMode === "vehicle"
      ? `/category/${encodeURIComponent(vehicleCategory)}`
      : `/directory/${encodeURIComponent(sectionSlug || "shops")}`;

  return (
    <AppShell
      title="നമ്പർ ചേർക്കുക (Add Number)"
      subtitle="കടകൾ, സർവീസുകൾ അല്ലെങ്കിൽ വാഹന നമ്പറുകൾ ചേർക്കുക"
      back={backHref}
    >
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5">
        <button
          type="button"
          onClick={() => setEntryMode("directory")}
          className={`rounded-xl py-2 text-xs font-extrabold transition ${
            entryMode === "directory"
              ? "bg-emerald-700 text-white shadow-sm"
              : "text-slate-700 hover:bg-white"
          }`}
        >
          🏪 കട / സർവീസ് നമ്പർ
        </button>
        <button
          type="button"
          onClick={() => setEntryMode("vehicle")}
          className={`rounded-xl py-2 text-xs font-extrabold transition ${
            entryMode === "vehicle"
              ? "bg-emerald-700 text-white shadow-sm"
              : "text-slate-700 hover:bg-white"
          }`}
        >
          🛺 വാഹന നമ്പർ
        </button>
      </div>

      {errorMsg ? (
        <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-800">
          ⚠️ {errorMsg}
        </div>
      ) : null}

      {successMsg ? (
        <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
          ✅ {successMsg}
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        {entryMode === "directory" ? (
          <>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                വിഭാഗം (Section)
              </label>
              <select
                value={sectionSlug}
                onChange={(e) => {
                  setSectionSlug(e.target.value);
                  setSubCategory("");
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
              >
                {DIRECTORY_SECTIONS.map((sec) => (
                  <option key={sec.slug} value={sec.slug}>
                    {sec.emoji} {sec.title} ({sec.malayalam})
                  </option>
                ))}
              </select>
            </div>

            {availableSubs.length > 0 ? (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  സബ്-സെക്ഷൻ (Sub-Section)
                </label>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
                >
                  <option value="">-- സബ്-സെക്ഷൻ തിരഞ്ഞെടുക്കുക --</option>
                  {availableSubs.map((sub) => (
                    <option key={sub.slug} value={sub.slug}>
                      {sub.emoji} {sub.malayalam} ({sub.name})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                വാഹന വിഭാഗം (Vehicle Category)
              </label>
              <select
                value={vehicleCategory}
                onChange={(e) => setVehicleCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.emoji} {cat.name} ({cat.malayalam})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                വാഹന നമ്പർ (Vehicle Number)
              </label>
              <Input
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                placeholder="ഉദാ: KL-56-A-1234"
              />
            </div>
          </>
        )}

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">
            പേര് (Name) *
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              entryMode === "vehicle"
                ? "ഡ്രൈവറുടെ / വാഹന ഉടമയുടെ പേര്"
                : "കടയുടെ / സർവീസിന്റെ പേര്"
            }
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">
            മൊബൈൽ നമ്പർ (Mobile Number) *
          </label>
          <Input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10 അക്ക മൊബൈൽ നമ്പർ"
            required
          />
        </div>

        {entryMode === "directory" ? (
          <>
            <div className="flex items-center gap-2 pt-1">
              <input
                id="isGlobalCheck"
                type="checkbox"
                checked={isGlobal}
                onChange={(e) => setIsGlobal(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-700"
              />
              <label
                htmlFor="isGlobalCheck"
                className="text-xs font-bold text-slate-700"
              >
                എല്ലാ ടൗണുകളിലും പൊതുവായി കാണിക്കുക (All Towns)
              </label>
            </div>

            {!isGlobal ? (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  പ്രദേശം / ടൗൺ (Town)
                </label>
                <select
                  value={townId}
                  onChange={(e) => setTownId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
                >
                  {towns.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.name} {t.nameMl ? `(${t.nameMl})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                സ്ഥലം / വിലാസം (Address)
              </label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="ഉദാ: നന്തി ബസാർ, മെയിൻ റോഡ്"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                സമയം / കുറിപ്പ് (Timing / Notes)
              </label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ഉദാ: രാവിലെ 8 മുതൽ രാത്രി 9 വരെ"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                പ്രദേശം / ടൗൺ (Town)
              </label>
              <select
                value={townId}
                onChange={(e) => setTownId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
              >
                {towns.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.name} {t.nameMl ? `(${t.nameMl})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                സമയം / വിവരങ്ങൾ (Timing / Details)
              </label>
              <Input
                value={vehicleNotes}
                onChange={(e) => setVehicleNotes(e.target.value)}
                placeholder="ഉദാ: Day & night service / 4+1 seats"
              />
            </div>
          </>
        )}

        <Button
          type="submit"
          disabled={submitting}
          className="w-full justify-center py-3 text-sm font-extrabold"
        >
          {submitting ? "സേവ് ചെയ്യുന്നു..." : "＋ നമ്പർ ചേർക്കുക (Save)"}
        </Button>
      </form>
    </AppShell>
  );
}

export default function AddNumberPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-center text-sm font-bold text-slate-600">
          ലോഡ് ചെയ്യുന്നു...
        </div>
      }
    >
      <AddNumberContent />
    </Suspense>
  );
}