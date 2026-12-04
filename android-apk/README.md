# Nattu Vandi – Android APK wrapper

This directory contains a small native Android WebView launcher for the existing
Next.js + PostgreSQL application. The APK is **not an offline copy** of the
backend: a permanent HTTPS deployment with a working Postgres database is
necessary for bookings, driver login and admin login. On first launch the APK
asks for that server URL. The URL is saved on the device and can be changed
using the overflow menu (⋮ → Change server address).

**Do not use a temporary preview URL as a production server.** Sandbox preview
links expire or are access-restricted. Host the website, set `DATABASE_URL`,
`AUTH_SECRET`, and your server-side admin credentials, then run
`npx drizzle-kit push` on the hosted Postgres database. Supply the final
public HTTPS URL to the APK.

### Finding the APK Base URL

Open the website's `/download` page and look for **APK Base URL**. Set
`NEXT_PUBLIC_APP_URL` to the permanent public HTTPS origin when building the
website. That page then displays a copyable server address; it does not assume
that a sandbox preview URL is a public deployment. Leave it unset until hosting
is ready. This is the website origin, not an admin ID, and has no `/admin` or
`/api` suffix. The app does not provision a public domain automatically.

## Build (Linux / macOS)

Requires JDK 17+, Android SDK Platform 35 + Build Tools 35.0.0 and a debug
signing key. From the repository root:

```bash
export JAVA_HOME=/path/to/jdk17
export ANDROID_HOME=/path/to/android-sdk
bash android-apk/build.sh
# Output: public/downloads/nattu-vandi-test.apk
```

The provided APK is a **debug-signed test build**. For public distribution,
create your own long-lived release signing key and replace the signing command
in `build.sh`. Keep the key private and backed up; Play Store releases require
an `.aab` built and signed with your release key.

Android 7+ (API 24) is supported. The wrapper enables WebView JavaScript, DOM
storage, cookies, browser history, native confirmation dialogs and tel:/mailto:
intents; HTTPS certificate errors are never bypassed.

An APK cannot be built for iOS. For iPhone use Safari → Share → Add to Home
Screen, or build a native iOS wrapper with Xcode on macOS.
