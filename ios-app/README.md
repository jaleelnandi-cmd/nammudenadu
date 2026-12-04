# Nattu Vandi for iPhone and iPad

This is a **native SwiftUI + WKWebView source project**, targeting iOS 16.4+ (the Safari minimum for the Tailwind 4 web UI).
It loads the same published Nattu Vandi website and PostgreSQL backend as the
web and Android versions. It is not an Expo/Supabase rewrite, an offline copy of
the server, or an installable IPA. No admin credentials or signing secrets are
included. There are no third-party iOS SDKs or CocoaPods dependencies.

## What is included

- Xcode project and shared `NattuVandi` scheme.
- Lighthouse/auto app icon and English + Malayalam branding.
- Persistent `WKWebsiteDataStore.default()` for cookies and browser storage.
- Native Back/Home/Reload controls, site sharing and external-browser support.
- Safe `tel:` and `mailto:` handoff to system apps.
- Native implementations of JS alert/confirm/prompt (needed by existing trip,
  driver and admin actions).
- HTTPS-only main-site navigation, external links outside the web view, and
  connection-error/retry UI. TLS validation is never bypassed.
- A UserDefaults required-reason privacy manifest for saving an app-only server
  preference. This is NOT a claim that the web backend collects no data.

## 1. Publish the web backend first

Deploy the existing Next.js application and PostgreSQL database at a permanent,
public HTTPS origin. Apply its Drizzle schema and confirm `/api/health` is OK.
Temporary or access-protected sandbox preview URLs cannot be used by the native
app. All API routes remain on the same origin, including the body-authenticated
admin session flow. No changes to business tables or credentials are required.

## 2. Open on a Mac

Install a current Xcode release (Xcode 16+ for this project), then:

```bash
open NattuVandi.xcodeproj
```

Select the **NattuVandi** target → **Signing & Capabilities**:
- Choose your Apple development team.
- Keep automatic signing enabled.
- Replace `in.nandibazar.nattuvandi` with a bundle ID registered to your team if
  necessary.

Set `NattuServerURL` in `Resources/Info.plist` to your final HTTPS website origin.
A configured release opens that website immediately and locks server switching.
An unconfigured development build shows a server-address setup screen and saves
that address on the device. Do not ship setup mode to village customers.

## 3. Build and test

From this directory, on macOS:

```bash
# Use YOUR actual public HTTPS origin, not the example below.
NATTU_SERVER_URL=https://your-deployed-domain.com bash build-ios.sh simulator
```

The simulator build does not require distribution signing. Choose an installed
simulator in Xcode and Run, or install the generated .app with:

```bash
xcrun simctl install booted build/simulator/Build/Products/Debug-iphonesimulator/NattuVandi.app
xcrun simctl launch booted in.nandibazar.nattuvandi
```

Use a real iPhone/iPad to test phone dialing, email, lifecycle and persistence.
Simulator availability of those system apps is limited.

## 4. Archive for TestFlight / App Store

An Apple Developer Program membership and valid distribution signing are needed.
Sign into Xcode with your own Apple account; do not put credentials in source.

```bash
export APPLE_DEVELOPMENT_TEAM=YOUR_TEAM_ID
export NATTU_SERVER_URL=https://your-deployed-domain.com
# Optional: export IOS_BUNDLE_ID=your.registered.bundle.id
bash build-ios.sh archive
```

The script opens the `.xcarchive` in Xcode Organizer. Choose **Distribute App** →
**App Store Connect** for TestFlight/App Store. Complete signing/upload using
Xcode. An IPA can only be exported using a valid signing/distribution method;
one has NOT been generated or signed in the Linux workspace.

## Release checklist

- Public backend reachable, HTTPS certificate valid, no preview URL in Info.plist.
- Complete a trip, verify sequential locking, submit/edit a rating, call/email,
  log in as driver/admin, close/reopen, then explicitly log out.
- Verify connection loss displays retry/error and never falsely confirms a trip.
- Test on current iOS and the minimum supported iOS 16.4 release.
- Publish a privacy policy and accurate App Store privacy labels covering the
  backend's names, mobile numbers, trip locations, identifiers and review content.
  Review the manifest and any hosting/analytics services before submission.
- Provide App Review with an appropriate demo account and working backend.
  Approval is not guaranteed; a web-view app still has to meet Apple's minimum
  functionality and all other review requirements.

## Shared data and device storage

Driver/admin accounts and live bookings use the same backend. Customer tracking
references and sessions are stored separately in Safari, an installed PWA and
this native web view; they do not automatically transfer between those clients.
Changing the server origin also changes the browser storage boundary.

The existing website UI, categories, Malayalam/English labels, ratings and
admin features are delivered from the server. Future web fixes do not need a
new iOS binary unless native behavior changes.
