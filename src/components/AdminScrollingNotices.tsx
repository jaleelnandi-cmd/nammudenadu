"use client";

import React, { useEffect, useState } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { apiFetch } from "@/lib/client";
import type {
  NoticeScope,
  NoticeScrollMode,
  NoticeTextTone,
  ScrollingNoticeItem,
} from "@/lib/scrolling-notice";

const FOLDER_OPTIONS = [
  { slug: "entertainment", label: "വിനോദം / Entertainment (entertainment)" },
  { slug: "services", label: "സർവീസുകൾ / Services (services)" },
  { slug: "shop", label: "കടകൾ / Shops (shop)" },
  { slug: "hospital", label: "ആശുപത്രികൾ / Hospitals (hospital)" },
  { slug: "government", label: "സർക്കാർ ഓഫീസുകൾ / Government (government)" },
  { slug: "emergency", label: "അടിയന്തര സേവനങ്ങൾ / Emergency (emergency)" },
  { slug: "hotel", label: "ഹോട്ടലുകൾ / Hotels (hotel)" },
  { slug: "places_of_worship", label: "ആരാധനാലയങ്ങൾ / Worship (places_of_worship)" },
  { slug: "palliative_care", label: "പാലിയേറ്റീവ് കെയർ / Palliative (palliative_care)" },
  { slug: "institutions_finance", label: "സ്ഥാപനങ്ങൾ & ധനകാര്യം / Finance (institutions_finance)" },
  { slug: "home_products", label: "വീട്ടുപകരണങ്ങൾ / Home Products (home_products)" },
  { slug: "representatives", label: "ജനപ്രതിനിധികൾ / Representatives (representatives)" },
];

function createEmptyNotice(): ScrollingNoticeItem {
  return {
    id: "notice-" + String(Date.now()) + "-" + Math.random().toString(36).slice(2, 6),
    messageMl: "",
    scope: "main",
    sectionSlug: "entertainment",
    subFolderSlug: "",
    scrollMode: "continuous",
    expiresAt: "",
    active: true,
    textTone: "blue",
    updatedAt: new Date().toISOString(),
  };
}

export function AdminScrollingNotices() {
  const [notices, setNotices] = useState<ScrollingNoticeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ notices: ScrollingNoticeItem[] }>("/api/admin/notices")
      .then((res) => {
        if (!active) return;
        setNotices(Array.isArray(res.notices) ? res.notices : []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load scrolling notices.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function updateItem(id: string, patch: Partial<ScrollingNoticeItem>) {
    setNotices((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  function removeItem(id: string) {
    setNotices((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleSaveAll() {
    setError(null);
    setSuccess(null);
    const valid = notices.filter((n) => n.messageMl.trim().length > 0);
    setSaving(true);
    try {
      const res = await apiFetch<{ notices: ScrollingNoticeItem[] }>("/api/admin/notices", {
        method: "POST",
        json: { notices: valid },
      });
      setNotices(res.notices ?? valid);
      setSuccess("മലയാളം സ്ക്രോളിംഗ് അറിയിപ്പുകൾ സേവ് ചെയ്തു (Saved).");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save scrolling notices.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-4 sm:p-5 space-y-4 border-sky-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            മലയാളം സ്ക്രോളിംഗ് അറിയിപ്പ് (Scrolling Notice Manager)
          </h2>
          <p className="text-xs text-slate-600">
            മലയാളത്തിൽ ടൈപ്പ് ചെയ്ത് കോപ്പി-പേസ്റ്റ് ചെയ്യുക. മെയിൻ പേജിലോ പ്രത്യേക ഫോൾഡർ/സബ്-ഫോൾഡറിലോ, നിശ്ചിത സമയം വരെ, One Time അല്ലെങ്കിൽ Continuous ആയി സ്ക്രോൾ ചെയ്ത് കാണിക്കാം.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setNotices((prev) => [...prev, createEmptyNotice()])}
          >
            + പുതിയ അറിയിപ്പ് (Add Notice)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving || loading}
            onClick={() => void handleSaveAll()}
          >
            {saving ? "Saving..." : "Save Notices"}
          </Button>
        </div>
      </div>

      {error ? <Alert kind="error">{error}</Alert> : null}
      {success ? <Alert kind="success">{success}</Alert> : null}

      {loading ? (
        <p className="text-xs text-slate-500">Loading scrolling notices...</p>
      ) : notices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-600">
          ഇപ്പോൾ സ്ക്രോളിംഗ് അറിയിപ്പുകളൊന്നുമില്ല. <strong>+ പുതിയ അറിയിപ്പ്</strong> ക്ലിക്ക് ചെയ്ത് മലയാളം സന്ദേശം ചേർക്കുക.
        </div>
      ) : (
        <div className="space-y-3">
          {notices.map((item, index) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-blue-950">
                  അറിയിപ്പ് #{index + 1}
                </span>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={item.active}
                      onChange={(e) => updateItem(item.id, { active: e.target.checked })}
                    />
                    Active
                  </label>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    Delete
                  </button>
                </div>
              </div>

              <Field label="മലയാളം സന്ദേശം (Paste Malayalam Text Here)" required>
                <textarea
                  rows={2}
                  value={item.messageMl}
                  onChange={(e) => updateItem(item.id, { messageMl: e.target.value })}
                  placeholder="ഉദാഹരണത്തിന്: ഇന്ന് വൈകുന്നേരം 6 മണി മുതൽ നന്തി ബസാറിൽ ഉത്സവം ആരംഭിക്കുന്നു..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-blue-950 focus:border-blue-600 focus:outline-none"
                />
              </Field>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="കാണേണ്ട സ്ഥലം (Page / Folder)">
                  <select
                    value={item.scope}
                    onChange={(e) =>
                      updateItem(item.id, { scope: e.target.value as NoticeScope })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    <option value="main">Main Page (മെയിൻ പേജ്)</option>
                    <option value="folder">Specific Folder / Sub-folder (ഫോൾഡർ / സെക്ഷൻ)</option>
                  </select>
                </Field>

                {item.scope === "folder" ? (
                  <>
                    <Field label="ഫോൾഡർ / സെക്ഷൻ (Section Slug)">
                      <select
                        value={item.sectionSlug}
                        onChange={(e) =>
                          updateItem(item.id, { sectionSlug: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                      >
                        {FOLDER_OPTIONS.map((opt) => (
                          <option key={opt.slug} value={opt.slug}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="സബ്-ഫോൾഡർ Slug (Optional)">
                      <Input
                        value={item.subFolderSlug}
                        onChange={(e) =>
                          updateItem(item.id, { subFolderSlug: e.target.value })
                        }
                        placeholder="എല്ലാ സബ്-ഫോൾഡറിനും ഒഴിച്ചിടുക"
                      />
                    </Field>
                  </>
                ) : null}

                <Field label="സ്ക്രോൾ രീതി (Scroll Mode)">
                  <select
                    value={item.scrollMode}
                    onChange={(e) =>
                      updateItem(item.id, {
                        scrollMode: e.target.value as NoticeScrollMode,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    <option value="continuous">Continuous (തുടർച്ചയായി സ്ക്രോൾ ചെയ്യും)</option>
                    <option value="once">One Time (ഓപ്പൺ ചെയ്യുമ്പോൾ ഒരു തവണ മാത്രം)</option>
                  </select>
                </Field>

                <Field label="എത്ര മണി വരെ കാണണം (Expires Until)">
                  <Input
                    type="datetime-local" className="w-full min-w-[210px]"
                    value={item.expiresAt}
                    onChange={(e) =>
                      updateItem(item.id, { expiresAt: e.target.value })
                    }
                  />
                </Field>

                <Field label="അക്ഷരത്തിന്റെ നിറം (Text Color on Light BG)">
                  <select
                    value={item.textTone}
                    onChange={(e) =>
                      updateItem(item.id, {
                        textTone: e.target.value as NoticeTextTone,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    <option value="blue">Blue (നീല അക്ഷരങ്ങൾ)</option>
                    <option value="black">Black (കറുത്ത അക്ഷരങ്ങൾ)</option>
                  </select>
                </Field>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
