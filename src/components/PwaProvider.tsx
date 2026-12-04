"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type PwaState = {
  platform: "ios" | "android" | "web";
  embedded: boolean;
  native: boolean;
  installed: boolean;
  canInstall: boolean;
  installing: boolean;
  updateAvailable: boolean;
  notice: string | null;
  install: () => Promise<void>;
  applyUpdate: () => void;
};
const Context = createContext<PwaState | null>(null);

/** Installation is optional: no service worker or install failure can block the app. */
export function PwaProvider({ children }: { children: ReactNode }) {
  const [platform, setPlatform] = useState<PwaState["platform"]>("web");
  const [embedded, setEmbedded] = useState(false);
  const [native, setNative] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [installing, setInstalling] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const reloadForUpdate = useRef(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const nativeShell = /NattuVandi-iOS/i.test(ua);
    const inFrame = window.self !== window.top;
    setPlatform(ios ? "ios" : /Android/i.test(ua) ? "android" : "web");
    setNative(nativeShell);
    setEmbedded(inFrame);
    const standalone = window.matchMedia("(display-mode: standalone)");
    const updateInstalled = () => setInstalled(standalone.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone) || nativeShell);
    updateInstalled();
    standalone.addEventListener("change", updateInstalled);
    const beforeInstall = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent); };
    const installedEvent = () => { setInstalled(true); setPrompt(null); setNotice("നമ്മുടെ നാട് (Nammude Nadu) has been installed."); };
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", installedEvent);
    return () => {
      standalone.removeEventListener("change", updateInstalled);
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", installedEvent);
    };
  }, []);

  useEffect(() => {
    // Do not claim the host platform's origin while inside an embedded preview.
    // Native WKWebView handles connection errors itself; browser SW support is
    // not a prerequisite for the signed iOS wrapper.
    if (!("serviceWorker" in navigator) || !window.isSecureContext || window.self !== window.top || /NattuVandi-iOS/i.test(navigator.userAgent)) return;
    let cancelled = false;
    let registration: ServiceWorkerRegistration | undefined;
    let installingWorker: ServiceWorker | null = null;
    const changed = () => {
      if (!cancelled && installingWorker?.state === "installed" && navigator.serviceWorker.controller) {
        setWaiting(registration?.waiting ?? installingWorker);
      }
    };
    const updateFound = () => {
      installingWorker = registration?.installing ?? null;
      installingWorker?.addEventListener("statechange", changed);
    };
    const controlled = () => {
      if (reloadForUpdate.current) window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", controlled);
    void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        if (cancelled) return;
        registration = reg;
        if (reg.waiting) setWaiting(reg.waiting);
        reg.addEventListener("updatefound", updateFound);
      })
      .catch(() => {
        // Auth, bookings and the website remain fully usable without a worker.
        if (!cancelled) setNotice("Browser installation support is unavailable here. You can still use the website normally.");
      });
    return () => {
      cancelled = true;
      registration?.removeEventListener("updatefound", updateFound);
      installingWorker?.removeEventListener("statechange", changed);
      navigator.serviceWorker.removeEventListener("controllerchange", controlled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!prompt) {
      setNotice("Use your browser's Install app or Add to Home Screen option. On iPhone, use Safari's Share menu.");
      return;
    }
    setInstalling(true);
    setNotice(null);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      setNotice(choice.outcome === "accepted" ? "Installation requested. Follow the browser prompt to finish." : "Installation cancelled. You can still use the web app.");
    } catch {
      setNotice("Your browser could not open the install prompt. Use its menu instead.");
    } finally {
      setPrompt(null);
      setInstalling(false);
    }
  }, [prompt]);

  const applyUpdate = useCallback(() => {
    if (!waiting || !window.confirm("Reload നമ്മുടെ നാട് to apply the update? Unsaved form entries will be lost.")) return;
    reloadForUpdate.current = true;
    waiting.postMessage({ type: "SKIP_WAITING" });
  }, [waiting]);

  return (
    <Context.Provider value={{ platform, embedded, native, installed, canInstall: !!prompt && !embedded && !native, installing, updateAvailable: !!waiting, notice, install, applyUpdate }}>
      {children}
    </Context.Provider>
  );
}

export function usePwa() {
  const context = useContext(Context);
  if (!context) throw new Error("usePwa must be used inside PwaProvider");
  return context;
}
