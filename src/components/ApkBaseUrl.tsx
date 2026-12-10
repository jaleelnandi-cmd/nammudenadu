"use client";

import { useEffect, useRef, useState } from "react";
import { Button, inputClass } from "@/components/ui";
import { PUBLIC_APP_ORIGIN } from "@/lib/deployment";

/** One server address for the web, iOS and Android clients. */
export function AppServerAddress() {
  const [currentOrigin, setCurrentOrigin] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { setCurrentOrigin(window.location.origin); }, []);

  async function copy() {
    if (!PUBLIC_APP_ORIGIN) return;
    try {
      await navigator.clipboard.writeText(PUBLIC_APP_ORIGIN);
      setNotice("Server address copied. Use it for the iOS or Android app.");
    } catch {
      field.current?.focus(); field.current?.select();
      setNotice("The address is selected. Use your device's Copy option.");
    }
  }

  return (
    <section aria-labelledby="app-server-heading" className={`mt-5 rounded-2xl border p-4 text-sm ${PUBLIC_APP_ORIGIN ? "border-emerald-200 bg-white text-emerald-950" : "border-amber-200 bg-white text-amber-950"}`}>
      <h3 id="app-server-heading" className="font-bold">Shared app address Â· à´µàµ†à´¬àµ à´µà´¿à´²à´¾à´¸à´‚</h3>
      <p className="mt-2 leading-relaxed">Web, iOS, and Android connect to the same hosted à´¨à´®àµà´®àµà´Ÿàµ† à´¨à´¾à´Ÿàµ (Nammude Nadu) server. This address is not an admin ID or password.</p>
      {PUBLIC_APP_ORIGIN ? (
        <div className="mt-3 space-y-2">
          <label className="block text-xs font-semibold" htmlFor="app-base-url">Configured public HTTPS address</label>
          <input ref={field} id="app-base-url" value={PUBLIC_APP_ORIGIN} readOnly className={inputClass} onFocus={(event) => event.currentTarget.select()} />
          <Button type="button" onClick={() => void copy()} className="w-full">Copy server address</Button>
          <p className="text-xs">Use only this originâ€”no /admin or /api suffix.</p>
          {notice ? <p role="status" className="text-xs font-medium">{notice}</p> : null}
        </div>
      ) : (
        <div className="mt-3 rounded-xl border border-amber-200 bg-white/70 p-3">
          <p className="font-semibold">Public hosting still needs to be configured.</p>
          <p className="mt-1 leading-relaxed">Publish the website and PostgreSQL backend at a permanent public HTTPS address before sharing an installed app. The temporary preview is for testing, not a permanent app server.</p>
        </div>
      )}
      {!PUBLIC_APP_ORIGIN && currentOrigin ? (
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer font-semibold">Current preview address</summary>
          <code className="mt-2 block break-all rounded-lg bg-white/70 p-2">{currentOrigin}</code>
          <p className="mt-2">This address may expire or require platform access. It is not advertised as your public deployment.</p>
        </details>
      ) : null}
    </section>
  );
}

export { AppServerAddress as ApkBaseUrl };

