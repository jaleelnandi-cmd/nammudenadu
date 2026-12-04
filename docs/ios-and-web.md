# Nattu Vandi: Web, iPhone/iPad and Android

## What is ready in this project

| Version | Implementation | Artifact / entry point |
| --- | --- | --- |
| Web | Existing fullstack Next.js + PostgreSQL app | `/` |
| Installed web app | Web manifest, PNG/maskable icons, Apple metadata, install UI, public-only service worker | `/download` → Web or iPhone/iPad |
| Native iOS | SwiftUI + persistent WKWebView shell for the same hosted app | `ios-app/NattuVandi.xcodeproj` / `/downloads/nattu-vandi-ios-source.zip` |
| Android | Existing debug-signed WebView APK | `/downloads/nattu-vandi-test.apk` |

There is **no signed IPA**, App Store release or permanent public deployment
created by the sandbox. iOS source/project structure can be checked on Linux,
but native compilation, simulator/device verification, signing and archiving
require a Mac with a current Xcode version. Distribution needs your own Apple
Developer account and signing team. App Store approval is not guaranteed.

## 1. Publish one shared backend

Use a Next.js-compatible Node host or platform and a managed PostgreSQL database.
The website, API routes and assets must share one public HTTPS origin. Do not
export the Next.js app as static HTML: its auth, bookings, ratings and locking
need the live server and database.

Configure these in the hosting provider's private environment settings:

- `DATABASE_URL`: the production PostgreSQL connection string. Include the
  provider's required SSL configuration. Never expose it with NEXT_PUBLIC_.
- `AUTH_SECRET`: a strong random secret for existing driver session signing.
- `ADMIN_USERNAME`, `ADMIN_PASSWORD`: server-only initial admin setup. Existing
  admin passwords are not overwritten; use the existing secure administration
  process to change them.
- `SEED_DEMO_DATA=false`: no sample drivers in a new production database.
- `NEXT_PUBLIC_APP_URL`: the final public HTTPS origin, e.g. your real domain.
  This is public and used for installation links and the shared server address.

Run from the project root in the configured deployment environment:

```bash
npm ci
npx drizzle-kit push
npm run build
npm run start
```

`drizzle.config.ts` loads the same environment files as Next.js; there is no
hard-coded local migration database. Back up an existing database before any
migration. For this platform-only change the business schema is unchanged.

Check the deployed `/api/health`, customer booking/directory, driver accept /
complete flow, ratings, admin login and CRUD. Test actual calling from a phone.
The temporary `*.e2b.app` preview is access-protected and must NOT be used as a
public install URL or embedded native server address.

Before public release, review the existing account-recovery security, privacy
policy, credential strength, rate limits, backups and data retention. A mobile
number by itself is not proof of account ownership. Do not ship demonstration
credentials or advertise the current setup as a security audit.

## 2. Install on iPhone / iPad without the App Store

1. Open the published website in Safari.
2. Share → Add to Home Screen.
3. If prompted, leave Open as Web App enabled, then tap Add.

The app has a proper 180px Apple touch icon, standalone metadata and safe-area
spacing. iOS 16.4+ is the recommended minimum for this Tailwind 4 interface.
There is no supported JavaScript command that automatically installs an iPhone
web app; the `/download` screen shows the real Safari steps instead.

## 3. Web and desktop installation

Open the same URL in a supported current browser. Customers still need no
account. Chrome/Edge can offer an Install app prompt; Safari on supported macOS
versions has File → Add to Dock. The installation UI uses beforeinstallprompt
only when the browser supplies it, with manual instructions otherwise.

An embedded preview cannot provide a normal browser installation flow. The
service worker intentionally does not register inside an iframe or the native
iOS shell; normal app functionality does not depend on its availability.

## 4. Native iOS build

Download the source ZIP from the iPhone/iPad section of `/download`, or open
`ios-app/NattuVandi.xcodeproj` on a Mac. See `ios-app/README.md` for simulator,
physical-device and archive instructions. Set `NattuServerURL` in Info.plist to
the permanent public HTTPS origin before release. A configured release opens
straight into the web app and does not ask villagers to type a server URL.

The native shell supports persistent website storage, phone/email links,
JavaScript confirmation dialogs, Back/Home/Reload, sharing and connection-error
retry. It does not contain database credentials or admin passwords. There are
no third-party native SDKs. The archive includes only explicitly allowlisted
source/resources, not signing keys or environment files.

## Storage and offline behavior

- Driver/admin credentials authenticate against the same server on all clients.
- Customer booking references and sessions are stored separately by each browser,
  installed PWA and native WebView. They are not silently synchronized between
  devices/apps. Keep the original client to track anonymous bookings.
- The service worker caches ONLY the offline notice and named public icon files.
- No `/api/*` response, authenticated HTML, RSC payload, admin token or mutation is
  cached by the worker. No booking is queued or falsely reported successful offline.
- Cached shell updates are user-triggered; an active form is never automatically
  reloaded. Saved local booking references and login storage are not cleared.
- Normal website features remain usable if service-worker registration fails.

## Validation / reproducible packaging

```bash
node scripts/package-ios.mjs
npx playwright install --with-deps chromium webkit
node scripts/test-platforms.mjs
node scripts/test-admin-login.mjs
```

`package-ios.mjs` parses the Xcode project, JSON and plist/XML resources, then
creates the source ZIP. This verifies project structure, not Swift compilation
or App Store readiness. The platform browser test checks manifest/icon metadata,
Safari-style iPhone rendering, install guidance, offline fallback and no caching
of private requests. Always test the native project on Xcode/iPhone before release.
