"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ClientApiError } from "@/lib/client";

type Options = {
  /** Poll interval in ms (only while the tab is visible). */
  intervalMs: number;
  /** Change this to force a re-subscribe (e.g. when the id list changes). */
  key?: string;
  enabled?: boolean;
  onUnauthorized?: (error: ClientApiError) => void;
};

/**
 * Lightweight "realtime" subscription: fetches immediately, then re-fetches on
 * an interval, on tab focus and on visibility change. Pauses in background tabs.
 */
export function usePolling<T>(fetcher: () => Promise<T>, options: Options) {
  const { intervalMs, key = "", enabled = true, onUnauthorized } = options;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetcherRef = useRef(fetcher);
  const unauthorizedRef = useRef(onUnauthorized);
  useEffect(() => {
    fetcherRef.current = fetcher;
    unauthorizedRef.current = onUnauthorized;
  });

  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const result = await fetcherRef.current();
      setData(result);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 401) {
        unauthorizedRef.current?.(err);
      }
      setError(err instanceof Error ? err.message : "Connection problem");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();

    const tick = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const id = window.setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("online", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
      window.removeEventListener("online", tick);
    };
  }, [refresh, intervalMs, enabled, key]);

  return { data, setData, error, loading, lastUpdated, refresh };
}
