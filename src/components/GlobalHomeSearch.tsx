"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { GoldMeshMicIcon } from "@/components/GoldMeshMicIcon";
import Link from "next/link";

type SearchListingItem = {
  id: number;
  name: string;
  malayalam?: string | null;
  phone: string;
  secondaryPhone?: string | null;
  townSlug?: string | null;
  category?: string | null;
  subCategory?: string | null;
  address?: string | null;
  isActive?: boolean;
};

type SpeechRecognitionAlternativeLike = {
  transcript?: string;
};

type SpeechRecognitionResultLike = {
  0?: SpeechRecognitionAlternativeLike;
  isFinal?: boolean;
};

type SpeechRecognitionEventLike = {
  results?: ArrayLike<SpeechRecognitionResultLike>;
};

type SpeechRecognitionErrorEventLike = {
  error?: string;
};

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

type VoiceLang = "ml-IN" | "en-IN";

const CACHE_KEY = "nammudenadu_home_search_cache_v4";

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function GlobalHomeSearch() {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SearchListingItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Default language is Malayalam ("ml-IN"); user can switch to English ("en-IN") anytime
  const [voiceLang, setVoiceLang] = useState<VoiceLang>("ml-IN");
  const [isListening, setIsListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const [isOnline, setIsOnline] = useState(true);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    setVoiceSupported(Boolean(getSpeechRecognitionConstructor()));
    if (typeof navigator !== "undefined") {
      setIsOnline(navigator.onLine);
    }

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => {
      setIsOnline(false);
      setIsListening(false);
      try {
        recognitionRef.current?.stop();
      } catch {}
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      try {
        recognitionRef.current?.stop();
      } catch {}
      recognitionRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {}

    async function loadListings() {
      setLoading(true);
      try {
        const res = await fetch("/api/directory?all=1");
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data?.listings)
          ? data.listings
          : Array.isArray(data)
            ? data
            : [];
        if (!cancelled && list.length > 0) {
          setItems(list);
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(list));
          } catch {}
        }
      } catch {} finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadListings();
    return () => {
      cancelled = true;
    };
  }, []);

  const canUseVoice = voiceSupported && isOnline;

  const handleSelectLang = (lang: VoiceLang) => {
    setVoiceLang(lang);
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
    }
  };

  const handleToggleVoiceSearch = () => {
    if (!canUseVoice) return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    const SpeechRecognitionCtor = getSpeechRecognitionConstructor();
    if (!SpeechRecognitionCtor) {
      setVoiceSupported(false);
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = voiceLang === "en-IN" ? "en-IN" : "ml-IN";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        const resultsList = event?.results;
        if (!resultsList || resultsList.length === 0) return;

        let transcript = "";
        for (let i = 0; i < resultsList.length; i += 1) {
          const piece = resultsList[i]?.[0]?.transcript;
          if (piece) transcript += piece;
        }

        const cleaned = transcript.replace(/[.。]+$/g, "").trim();
        if (cleaned) {
          setQuery(cleaned);
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const results = useMemo(() => {
    const raw = query.trim();
    if (raw.length < 2) return [];
    const qLower = raw.toLowerCase();
    const qDigits = raw.replace(/\D/g, "");

    const normalizeMl = (str: string) =>
      str
        .toLowerCase()
        .replace(/[\u200c\u200d\s]+/g, " ")
        .replace(/[ദധതഥ]/g, "ദ")
        .replace(/[ബഭപഫ]/g, "ബ")
        .replace(/[കഖഗഘ]/g, "ക")
        .replace(/[ജഝചഛ]/g, "ജ")
        .trim();

    const qNorm = normalizeMl(qLower);
    const qCompact = qNorm.replace(/\s+/g, "");
    const words = qNorm.split(/\s+/).filter((w) => w.length >= 2);

    const terms = new Set<string>([qLower, qNorm]);
    if (qLower.includes("ഓട്ടോ") || qLower.includes("auto") || qNorm.includes("ഓട്ടോ")) {
      ["auto", "ഓട്ടോ", "ഓട്ടോറിക്ഷ", "auto rickshaw", "rickshaw", "vehicle", "vehicles", "nattu-vandi"].forEach((t) =>
        terms.add(normalizeMl(t)),
      );
    }

    return items
      .filter((item) => {
        if (item.isActive === false) return false;
        const rec = item as unknown as Record<string, unknown>;
        const rawText = [
          item.name,
          item.malayalam,
          item.address,
          item.category,
          item.subCategory,
          rec.serviceType,
          rec.sub_category,
          rec.notes,
          rec.vehicleCategory,
          rec.vehicleNumber,
          rec.vehicleNotes,
          rec.townName,
          rec.townNameMl,
        ]
          .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
          .join(" ")
          .toLowerCase();

        const normText = normalizeMl(rawText);
        const compactText = normText.replace(/\s+/g, "");

        const directMatch = Array.from(terms).some(
          (term) =>
            term.length >= 2 &&
            (rawText.includes(term) ||
              normText.includes(term) ||
              (qCompact.length >= 2 && compactText.includes(term.replace(/\s+/g, "")))),
        );

        const wordMatch =
          words.length > 0 &&
          words.every((w) => normText.includes(w) || compactText.includes(w));

        const phoneDigits = `${item.phone || ""} ${item.secondaryPhone || ""}`.replace(/\D/g, "");
        const phoneMatch = qDigits.length >= 3 && phoneDigits.includes(qDigits);

        return directMatch || wordMatch || phoneMatch;
      })
      .slice(0, 15);
  }, [items, query]);

  const cleanTel = (num: string) => (num || "").replace(/[^0-9+]/g, "");

  const unavailableReason = !isOnline
    ? "Voice search unavailable offline"
    : !voiceSupported
      ? "Voice search not supported in this browser"
      : null;

  return (
    <section className="mx-auto w-full max-w-3xl px-3 pt-3 pb-1">
      <div className="relative rounded-2xl border border-emerald-200 bg-white/95 p-2.5 shadow-sm backdrop-blur">
        <div className="flex items-center gap-1.5">
          <span className="pl-2 text-lg" aria-hidden="true"></span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shop name or phone number (3+ letters/digits)..."
            aria-label="Search shop name or phone number"
            className="min-w-0 flex-1 bg-transparent py-1.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />

          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-200"
            >
              </button>
          ) : null}

          <div
            role="group"
            aria-label="Voice search language (Default Malayalam, switchable to English)"
            className={`flex shrink-0 items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-extrabold ${
              !canUseVoice ? "opacity-50" : ""
            }`}
          >
            <button
              type="button"
              disabled={!canUseVoice}
              onClick={() => handleSelectLang("ml-IN")}
              className={`rounded-md px-1.5 py-1 transition ${
                voiceLang === "ml-IN"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              } ${!canUseVoice ? "cursor-not-allowed" : ""}`}
              title="Default: Malayalam Voice Search"
            >
              ML
            </button>
            <button
              type="button"
              disabled={!canUseVoice}
              onClick={() => handleSelectLang("en-IN")}
              className={`rounded-md px-1.5 py-1 transition ${
                voiceLang === "en-IN"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              } ${!canUseVoice ? "cursor-not-allowed" : ""}`}
              title="Switch to English Voice Search"
            >
              EN
            </button>
          </div>

          <button
              type="button"
              disabled={!canUseVoice}
              onClick={handleToggleVoiceSearch}
              aria-disabled={!canUseVoice}
              aria-label={
                unavailableReason ||
                (isListening
                  ? "Stop voice search"
                  : `Voice search in ${voiceLang === "ml-IN" ? "Malayalam" : "English"}`)
              }
              title={
                unavailableReason ||
                `Speak in ${voiceLang === "ml-IN" ? "Malayalam (Default)" : "English"}`
              }
              className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition ${
                !canUseVoice
                  ? "cursor-not-allowed border-rose-200 bg-rose-50/80 opacity-65"
                  : isListening
                    ? "animate-pulse border-amber-300 bg-slate-950 ring-2 ring-amber-400/80"
                    : "border-amber-400/85 bg-gradient-to-b from-slate-900 to-slate-950 shadow-xs hover:border-amber-300 active:scale-95"
              }`}
            >
              {!canUseVoice ? (
                <span className="relative inline-flex items-center justify-center leading-none">
                  <GoldMeshMicIcon className="h-5 w-5 opacity-60" />
                  <span
                    aria-hidden="true"
                    className="-ml-1.5 -mt-2.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-600 text-[9px] font-black text-white shadow-2xs"
                  >
                    !
                  </span>
                </span>
              ) : (
                <GoldMeshMicIcon className="h-5 w-5" />
              )}
            </button>
        </div>

        {query.trim().length > 0 && query.trim().length < 3 ? (
          <p className="px-2 pt-1.5 text-xs text-slate-500">
            Type at least 3 letters or digits to search...
          </p>
        ) : null}

        {query.trim().length >= 3 ? (
          <div className="mt-2.5 max-h-80 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/70">
            {results.length === 0 ? (
              <div className="p-3 text-center text-xs font-medium text-slate-500">
                {loading ? "Searching..." : `No matching shops or numbers found for "${query.trim()}".`}
              </div>
            ) : (
              results.map((item) => {
                const href = item.category
                  ? `/directory/${encodeURIComponent(item.category)}${item.townSlug ? `?town=${encodeURIComponent(item.townSlug)}` : ""}`
                  : "/";
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 p-2.5 hover:bg-white transition-colors"
                  >
                    <Link href={href} className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-slate-900">
                        {item.name}
                      </div>
                      {item.malayalam ? (
                        <div className="truncate text-xs text-slate-600">
                          {item.malayalam}
                        </div>
                      ) : null}
                      {item.address ? (
                        <div className="truncate text-[11px] text-slate-500">
                          {item.address}
                        </div>
                      ) : null}
                    </Link>
                    {item.phone ? (
                      <a
                        href={`tel:${cleanTel(item.phone)}`}
                        className="shrink-0 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-emerald-700"
                      >
                        {item.phone}
                      </a>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}




