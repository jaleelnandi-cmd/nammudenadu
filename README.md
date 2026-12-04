# Nattu Vandi — നാട്ടുവണ്ടി, നന്തി ബസാർ

A production-style, mobile-first transport booking app for a Kerala village community, built with
**Next.js (App Router) + PostgreSQL (Drizzle ORM)** and installable on Android & iOS as a PWA.
The architecture mirrors the Expo + Supabase design 1:1 (see *Porting to Expo* below).

## Access levels

| Role | Auth | What they can do |
|------|------|------------------|
| **Customer** | none | Browse 5 vehicle categories, book a vehicle, see the driver directory & call drivers, track bookings saved on their device |
| **Driver** | mobile + password issued by admin, **persistent auto-login** (1-year httpOnly cookie) until Logout | See live open requests **only in their vehicle category**, atomically *Accept & Lock* an order, call the customer, complete / release trips |
| **Admin** | username + password | Add / edit / activate / deactivate / delete drivers, reset passwords, live overview of bookings & active trips |

Admin credentials are configured server-side via `ADMIN_USERNAME` / `ADMIN_PASSWORD` and the existing admins table. Keep environment files and passwords private; no credentials are included in the iOS source download.
Current admin session and transport details are in `docs/admin-login-troubleshooting.md` and `docs/admin-body-transport.md`. Review account recovery before a public launch: a known mobile number alone is not proof of ownership.
Demo drivers (password `driver123`): `9846000001` auto, `9846000006` auto, `9846000002` car,
`9846000003` traveller, `9846000004` bus, `9846000005` goods. Set `SEED_DEMO_DATA=false` to skip them.

## Run locally

```bash
npm install
# .env → DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
npx drizzle-kit push        # creates admins / drivers / bookings tables
npm run dev                 # http://localhost:3000
```

Environment variables: `DATABASE_URL` (required), `AUTH_SECRET` (set a long random string in
production), `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SEED_DEMO_DATA`, `NEXT_PUBLIC_APP_NAME`.

## Folder structure

```
src/
  db/schema.ts              Drizzle tables: admins, drivers, bookings (+ enums, indexes)
  db/seed.ts                idempotent first-run seed (default admin, demo drivers)
  lib/auth.ts               bcrypt passwords, JWT session cookies, getCurrentDriver/Admin
  lib/validation.ts         zod schemas (Indian mobile normalisation etc.)
  lib/categories.ts         the 5 vehicle categories (labels, Malayalam, icons)
  lib/client.ts             fetch helper + localStorage (AsyncStorage equivalent)
  lib/use-polling.ts        near-realtime subscription hook (polls while visible)
  app/page.tsx              Customer Home – 5 category cards
  app/category/[slug]/      Category options → book/ (form) · drivers/ (directory)
  app/my-bookings/          Customer tracking (device-saved booking IDs)
  app/driver/login/         Driver login (no sign-up)
  app/driver/page.tsx       Driver dashboard (auto-login via session cookie)
  app/admin/login/          Admin login
  app/admin/(panel)/        Protected admin layout → overview · drivers
  app/api/**                JSON API (see below)
  components/               UI kit, BookingCard, forms, dashboards
docs/supabase-schema.sql    Supabase version: tables, lock_booking() RPC, Realtime, RLS
```

## API

| Method & path | Who | Purpose |
|---|---|---|
| `POST /api/bookings` | public | create request (`status = open`) |
| `GET /api/bookings/track?ids=a,b` | public | track device-saved bookings (driver contact revealed once locked) |
| `POST /api/bookings/:id/cancel` | public | cancel while still open |
| `GET /api/drivers?category=auto` | public | active-driver directory (includes `averageRating` & `reviewCount`) |
| `POST /api/drivers/:id/call` | public | log a customer phone call (`callId`) to link post-call ratings |
| `GET /api/drivers/:id/reviews` | public | driver rating summary + latest verified customer reviews |
| `POST /api/reviews` | public | submit or update a 1–5 star rating & optional feedback (`source: "booking" \| "call"`) |
| `POST /api/driver/login` · `/logout` · `GET /me` | driver | session management |
| `GET /api/driver/requests` | driver | open requests in own category + active + recent trips |
| `POST /api/driver/requests/:id/accept` | driver | **sequential + atomic lock** – blocks with `409 DRIVER_HAS_ACTIVE_TRIP` if driver already has an active locked trip; otherwise locks `open` booking |
| `POST /api/driver/trips/:id` `{action: complete|release}` | driver | mark active trip **Completed** (`ട്രിപ്പ് കംപ്ലീറ്റ് ആയി`, unlocking next trip) or release it |
| `POST /api/admin/login` · `/logout` | admin | session |
| `GET/POST /api/admin/drivers`, `PATCH/DELETE /api/admin/drivers/:id`, `POST …/:id/password` | admin | driver management (password reset bumps `session_version` → all driver devices must log in again) |
| `GET /api/admin/overview` | admin | stats, active trips, recent bookings |
| `POST /api/admin/bookings/:id` `{action: cancel|complete}` | admin | clean-up |

## Android test APK

Download the test-signed APK at `/download` (file: `public/downloads/nattu-vandi-test.apk`).
The Android wrapper source and build instructions are in `android-apk/`. It asks for
**your permanent HTTPS website URL** when first launched. It is not a standalone
app: the Next.js server and PostgreSQL database must be deployed to the internet
before bookings or logins work in the APK. Sandbox preview links are temporary and
may be restricted; do not enter one as the permanent server URL. This APK is a
**test build** signed with a disposable development key, not a Play Store release.

## Web and iOS versions

Open **Get the app** in the footer (`/download`) for iPhone/iPad, Web and Android options.
The responsive fullstack web application remains the shared backend/UI for all platforms.

- **iPhone/iPad web app:** Safari → Share → Add to Home Screen. Apple touch icon,
  standalone metadata and safe-area support are included.
- **Web/desktop:** use the website immediately, or install through Chrome/Edge
  when supported. The page provides an actual browser install prompt or manual
  guidance, not a fake install button.
- **Native iOS source:** `ios-app/NattuVandi.xcodeproj`; download the source ZIP at
  `/downloads/nattu-vandi-ios-source.zip`. macOS, Xcode, a permanent HTTPS server
  and your Apple signing team are required for a signed build. No IPA is supplied.
- **Offline:** only a connection notice and public icons are cached. APIs, admin
  data, sessions and booking mutations are never cached or queued by the worker.

See **[docs/ios-and-web.md](docs/ios-and-web.md)** for deployment, storage boundaries
and verification. Configure `NEXT_PUBLIC_APP_URL` to the permanent public HTTPS
origin before distributing installed clients. Preview URLs are not production servers.

Rebuild the allowlisted native source archive with `node scripts/package-ios.mjs`.
Browser checks: `node scripts/test-platforms.mjs`.

## Porting to Expo (React Native) + Supabase

1. **Database** – run `docs/supabase-schema.sql` in Supabase. It contains the same tables, the
   `lock_booking()` / `finish_trip()` / `track_bookings()` / `cancel_booking()` RPCs, Realtime
   broadcast per booking, and RLS rules (drivers only see open rows of their own category).
2. **Auth** – drivers sign in with `supabase.auth.signInWithPassword({ email: `${mobile}@driver.local`, password })`.
   Configure the Supabase client with `storage: AsyncStorage` (or `expo-secure-store`) and
   `persistSession: true, autoRefreshToken: true` → persistent auto-login until `signOut()`.
   Admin creates drivers through an Edge Function using the service-role key
   (`auth.admin.createUser` + insert into `drivers`).
3. **Screens** map 1:1 to the folders above (`app/(customer)/index.tsx`, `category/[slug].tsx`,
   `book.tsx`, `drivers.tsx`, `my-bookings.tsx`, `driver/login.tsx`, `driver/index.tsx`,
   `admin/*`). Replace `localStorage` helpers in `src/lib/client.ts` with `AsyncStorage`,
   `<a href="tel:">` with `Linking.openURL('tel:+91…')`, and the polling hook with
   `supabase.channel(...).on('postgres_changes', …)` / `.on('broadcast', …)`.
4. **Build**
   ```bash
   npx create-expo-app@latest village-transport && cd village-transport
   npx expo install @supabase/supabase-js @react-native-async-storage/async-storage expo-secure-store expo-router
   npm i -g eas-cli && eas login && eas build:configure
   eas build -p android --profile preview      # .apk for testing
   eas build -p android --profile production   # .aab for Play Store
   eas build -p ios --profile production       # App Store (Apple developer account required)
   eas submit -p android / -p ios
   ```
