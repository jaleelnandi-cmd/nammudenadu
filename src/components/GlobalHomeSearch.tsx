"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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

const CACHE_KEY = "nammudenadu_home_search_cache_v1";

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
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    setVoiceSupported(Boolean(getSpeechRecognitionConstructor()));
    return () => {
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

  const handleSelectLang = (lang: VoiceLang) => {
    setVoiceLang(lang);
    setVoiceNotice(
      lang === "ml-IN"
        ? "മലയാളം വോയിസ് സെർച്ച് സെലക്ട് ചെയ്തു (Default)"
        : "Switched to English voice search"
    );
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
    }
  };

  const handleToggleVoiceSearch = () => {
    setVoiceNotice(null);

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
      setVoiceNotice(
        voiceLang === "ml-IN"
          ? "ഈ ബ്രൗസറിൽ വോയിസ് സെർച്ച് ലഭ്യമല്ല. Chrome അല്ലെങ്കിൽ Edge ഉപയോഗിക്കുക."
          : "Voice search is not supported in this browser. Please use Chrome or Edge."
      );
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = voiceLang === "en-IN" ? "en-IN" : "ml-IN";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceNotice(
          voiceLang === "ml-IN"
            ? "മലയാളത്തിൽ പറയൂ... (ഇംഗ്ലീഷിലേക്ക് മാറ്റാൻ EN തൊടുക)"
            : "Speak in English... (Tap ML for Malayalam)"
        );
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

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        setIsListening(false);
        const err = event?.error || "";
        if (err === "not-allowed" || err === "service-not-allowed") {
          setVoiceNotice(
            voiceLang === "ml-IN"
              ? "മൈക്രോഫോൺ അനുമതി (Microphone permission) അനുവദിക്കുക."
              : "Please allow microphone permission to use voice search."
          );
        } else if (err === "no-speech") {
          setVoiceNotice(
            voiceLang === "ml-IN"
              ? "ശബ്ദം കേട്ടില്ല. വീണ്ടും ശ്രമിക്കുക."
              : "No speech detected. Please try again."
          );
        } else {
          setVoiceNotice(
            voiceLang === "ml-IN"
              ? "വോയിസ് സെർച്ച് നിർത്തി. വീണ്ടും ശ്രമിക്കുക."
              : "Voice search stopped. Please try again."
          );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNotice(
        voiceLang === "ml-IN"
          ? "വോയിസ് സെർച്ച് ആരംഭിക്കാൻ കഴിഞ്ഞില്ല."
          : "Unable to start voice search."
      );
    }
  };

  const results = useMemo(() => {
    const raw = query.trim();
    if (raw.length < 3) return [];
    const qLower = raw.toLowerCase();
    const qDigits = raw.replace(/\D/g, "");

    return items
      .filter((item) => {
        if (item.isActive === false) return false;
        const nameMatch =
          (item.name || "").toLowerCase().includes(qLower) ||
          (item.malayalam || "").toLowerCase().includes(qLower) ||
          (item.address || "").toLowerCase().includes(qLower);
        const phoneDigits = `${item.phone || ""} ${item.secondaryPhone || ""}`.replace(/\D/g, "");
        const phoneMatch = qDigits.length >= 3 && phoneDigits.includes(qDigits);
        return nameMatch || phoneMatch;
      })
      .slice(0, 15);
  }, [items, query]);

  const cleanTel = (num: string) => (num || "").replace(/[^0-9+]/g, "");

  return (
    <section className="mx-auto w-full max-w-3xl px-3 pt-3 pb-1">
      <div className="relative rounded-2xl border border-emerald-200 bg-white/95 p-2.5 shadow-sm backdrop-blur">
        <div className="flex items-center gap-1.5">
          <span className="pl-2 text-lg" aria-hidden="true">🔍</span>
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (voiceNotice) setVoiceNotice(null);
            }}
            placeholder="Search shop name or phone number (3+ letters/digits)..."
            aria-label="Search shop name or phone number"
            className="min-w-0 flex-1 bg-transparent py-1.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />

          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setVoiceNotice(null);
              }}
              aria-label="Clear search"
              className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-200"
            >
              ✕
            </button>
          ) : null}

          <div
            role="group"
            aria-label="Voice search language (Default Malayalam, switchable to English)"
            className="flex shrink-0 items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-extrabold"
          >
            <button
              type="button"
              onClick={() => handleSelectLang("ml-IN")}
              className={`rounded-md px-1.5 py-1 transition ${
                voiceLang === "ml-IN"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="Default: Malayalam Voice Search"
            >
              ML
            </button>
            <button
              type="button"
              onClick={() => handleSelectLang("en-IN")}
              className={`rounded-md px-1.5 py-1 transition ${
                voiceLang === "en-IN"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="Switch to English Voice Search"
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleVoiceSearch}
            disabled={!voiceSupported}
            aria-label={
              isListening
                ? "Stop voice search"
                : `Voice search in ${voiceLang === "ml-IN" ? "Malayalam" : "English"}`
            }
            title={
              voiceSupported
                ? `Speak in ${voiceLang === "ml-IN" ? "Malayalam (Default)" : "English"}`
                : "Voice search not supported in this browser"
            }
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-sm transition ${
              isListening
                ? "animate-pulse border-rose-500 bg-rose-500 text-white shadow-sm"
                : voiceSupported
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
            }`}
          >
            {isListening ? "⏹" : "🎙️"}
          </button>
        </div>

        {voiceNotice ? (
          <p className="px-2 pt-1.5 text-[11px] font-semibold text-emerald-800">
            {voiceNotice}
          </p>
        ) : null}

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
                        📞 {item.phone}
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
