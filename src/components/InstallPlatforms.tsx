"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePwa } from "@/components/PwaProvider";
import { Alert, Button, buttonClass } from "@/components/ui";
import { PUBLIC_APP_ORIGIN } from "@/lib/deployment";

type Platform = "ios" | "web" | "android";
const platforms: { id: Platform; name: string; icon: string }[] = [
  { id: "ios", name: "iPhone / iPad", icon: "ðŸ“±" },
  { id: "web", name: "Web", icon: "ðŸŒ" },
  { id: "android", name: "Android", icon: "ðŸ¤–" },
];

/** Browser install UI; iOS shows real Safari instructions, never a fake APK/IPA button. */
export function InstallPlatforms() {
  const pwa = usePwa();
  const [platform, setPlatform] = useState<Platform>("web");
  const [showWebHelp, setShowWebHelp] = useState(false);
  const chosenByUser = useRef(false);
  useEffect(() => { if (!chosenByUser.current) setPlatform(pwa.platform); }, [pwa.platform]);

  function choose(next: Platform) { chosenByUser.current = true; setPlatform(next); }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-emerald-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/app-192.png" width="64" height="64" alt="Nattu Vandi" className="h-16 w-16 shrink-0 rounded-2xl" />
        <div>
          <h2 className="text-lg font-extrabold text-emerald-950">à´¨à´®àµà´®àµà´Ÿàµ† à´¨à´¾à´Ÿàµ Â· Nammude Nadu</h2>
          <p lang="ml" className="mt-1 text-sm text-emerald-800">à´¨à´¾à´Ÿàµà´Ÿà´¿à´²àµ† à´¸àµà´¥à´¾à´ªà´¨à´™àµà´™à´³àµà´‚ à´¨à´¾à´Ÿàµà´Ÿàµà´µà´£àµà´Ÿà´¿à´¯àµà´‚</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">The same local directory &amp; vehicle hub, in your browser or on your phone.</p>
        </div>
      </div>

      <div role="tablist" aria-label="Choose your platform" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {platforms.map((item, index) => (
          <button type="button" role="tab" id={`platform-${item.id}`} aria-selected={platform === item.id}
            aria-controls={`panel-${item.id}`} tabIndex={platform === item.id ? 0 : -1} key={item.id}
            onClick={() => choose(item.id)}
            onKeyDown={(event) => {
              const next = event.key === "ArrowRight" ? (index + 1) % 3 : event.key === "ArrowLeft" ? (index + 2) % 3 : event.key === "Home" ? 0 : event.key === "End" ? 2 : null;
              if (next !== null) { event.preventDefault(); choose(platforms[next].id); document.getElementById(`platform-${platforms[next].id}`)?.focus(); }
            }}
            className={`rounded-lg px-1 py-3 text-xs font-semibold transition ${platform === item.id ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600 hover:bg-white/60"}`}>
            <span aria-hidden="true" className="mb-1 block text-xl">{item.icon}</span>{item.name}
          </button>
        ))}
      </div>

      {pwa.embedded ? <Alert kind="info">You are in an embedded preview. Install from the published website opened directly in Safari, Chrome, or Edge.</Alert> : null}
      {pwa.installed ? <Alert kind="success">{pwa.native ? "You are using the iOS app." : "Nattu Vandi is installed on this device."}</Alert> : null}

      {platform === "ios" ? (
        <section role="tabpanel" id="panel-ios" aria-labelledby="platform-ios" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800">No App Store download needed</span>
          <h3 className="mt-3 text-lg font-extrabold">Add to your iPhone or iPad</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">Install the web app from Safari. It opens from your Home Screen with its own icon.</p>
          <ol className="mt-4 space-y-3 text-sm text-slate-700">
            <Step n={1}>Open the published Nattu Vandi website in <strong>Safari</strong>.</Step>
            <Step n={2}>Tap <strong>Share</strong> <span aria-hidden="true">â†‘</span> and choose <strong>Add to Home Screen</strong>.</Step>
            <Step n={3}>If shown, enable <strong>Open as Web App</strong>, then tap <strong>Add</strong>.</Step>
          </ol>
          {PUBLIC_APP_ORIGIN ? <a href={PUBLIC_APP_ORIGIN} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "lg", "mt-5 w-full")}>Open published website â†—</a> : null}
          <p lang="ml" className="mt-4 text-xs leading-relaxed text-emerald-800">Safari à´¤àµà´±à´¨àµà´¨àµ Share â†’ Add to Home Screen à´¤à´¿à´°à´žàµà´žàµ†à´Ÿàµà´•àµà´•àµà´•.</p>
          <details className="mt-5 border-t border-slate-100 pt-4 text-sm">
            <summary className="cursor-pointer font-semibold text-slate-700">Native iOS / TestFlight project</summary>
            <p className="mt-3 text-xs leading-relaxed text-slate-600">A SwiftUI + WKWebView Xcode project is included. It uses the same live website, sessions, and database. A signed iOS app must be built on a Mac with Xcode and your Apple signing team.</p>
            <a href="/downloads/nattu-vandi-ios-source.zip" download className={buttonClass("outline", "md", "mt-3 w-full")}>Download iOS source project</a>
            <p className="mt-2 text-[11px] text-slate-500">Source ZIPâ€”not an installable .ipa. App Store approval and signing are not included.</p>
          </details>
        </section>
      ) : platform === "web" ? (
        <section role="tabpanel" id="panel-web" aria-labelledby="platform-web" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800">Phone Â· tablet Â· computer</span>
          <h3 className="mt-3 text-lg font-extrabold">Use Nattu Vandi on the web</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">No download or customer account needed. Open the app to book a vehicle, call a driver, or track a request.</p>
          <Link href="/" className={buttonClass("primary", "lg", "mt-4 w-full")}>Open web app â†’</Link>
          {!pwa.installed && pwa.canInstall ? (
            <Button onClick={() => void pwa.install()} loading={pwa.installing} variant="outline" size="lg" className="mt-2 w-full">Install web app</Button>
          ) : !pwa.installed ? (
            <Button onClick={() => setShowWebHelp((shown) => !shown)} variant="outline" className="mt-2 w-full" aria-expanded={showWebHelp} aria-controls="web-install-help">{showWebHelp ? "Hide installation help" : "How to install in your browser"}</Button>
          ) : null}
          {showWebHelp ? (
            <div id="web-install-help" className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              <p><strong>Chrome / Edge:</strong> choose Install app from the address bar or browser menu.</p>
              <p className="mt-2"><strong>iPhone / iPad:</strong> Safari â†’ Share â†’ Add to Home Screen.</p>
              <p className="mt-2"><strong>Safari on Mac:</strong> use File â†’ Add to Dock when available.</p>
            </div>
          ) : null}
        </section>
      ) : (
        <section role="tabpanel" id="panel-android" aria-labelledby="platform-android" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-amber-800">Android 7.0+ Â· Test build</span>
          <h3 className="mt-3 text-lg font-extrabold">Android APK</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">The existing debug-signed test APK is still available. It needs the permanent HTTPS server address when first opened.</p>
          <a href="/downloads/nattu-vandi-test.apk" download="nattu-vandi-test.apk" className={buttonClass("primary", "lg", "mt-4 w-full")}>Download Android APK</a>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">Open the downloaded file and allow installation from your browser or Files app when Android asks.</p>
          <button type="button" onClick={() => choose("web")} className="mt-3 text-sm font-semibold text-emerald-700 underline">Or install the web app from Chrome</button>
        </section>
      )}

      {pwa.notice ? <Alert kind="info">{pwa.notice}</Alert> : null}
      {pwa.updateAvailable ? <div className="rounded-xl bg-white p-3"><p className="text-sm text-emerald-900">A web-app update is ready.</p><Button size="sm" onClick={pwa.applyUpdate} className="mt-2">Reload to update</Button></div> : null}
      <p className="text-xs leading-relaxed text-slate-500">An internet connection is required for bookings and live trip updates. Driver and admin accounts use the same server. Customer booking references stay in the browser or app where they were saved.</p>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return <li className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">{n}</span><span className="pt-0.5 leading-relaxed">{children}</span></li>;
}

