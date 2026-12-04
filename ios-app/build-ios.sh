#!/usr/bin/env bash
# macOS + full Xcode required. No signing key or Apple login is stored here.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
MODE="${1:-simulator}"
if [[ "$(uname -s)" != Darwin ]] || ! command -v xcodebuild >/dev/null; then
  echo "An iOS binary must be built on macOS with Xcode. This is a source project, not an IPA." >&2
  exit 1
fi
if [[ "$MODE" != simulator && "$MODE" != archive ]]; then
  echo "Usage: bash build-ios.sh [simulator|archive]" >&2
  exit 1
fi

# Set the public backend URL in the compiled app. Never use a private preview URL.
if [[ -n "${NATTU_SERVER_URL:-}" ]]; then
  python3 - "$ROOT/Resources/Info.plist" "$NATTU_SERVER_URL" <<'PY'
import plistlib, sys
from urllib.parse import urlsplit
file, raw = sys.argv[1:]
u = urlsplit(raw.strip())
host = (u.hostname or '').lower().rstrip('.')
if u.scheme != 'https' or not host or u.username or u.password or host in ('localhost', '127.0.0.1', '::1') or host.endswith(('.e2b.app', '.e2b.dev', '.localhost')):
    raise SystemExit('NATTU_SERVER_URL must be a permanent public HTTPS origin, not a preview URL.')
with open(file, 'rb') as f: data = plistlib.load(f)
data['NattuServerURL'] = 'https://' + u.netloc + '/'
with open(file, 'wb') as f: plistlib.dump(data, f, sort_keys=False)
PY
fi

if [[ "$MODE" == simulator ]]; then
  xcodebuild -project "$ROOT/NattuVandi.xcodeproj" -scheme NattuVandi \
    -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
    -derivedDataPath "$ROOT/build/simulator" CODE_SIGNING_ALLOWED=NO build
  echo "Simulator app: $ROOT/build/simulator/Build/Products/Debug-iphonesimulator/NattuVandi.app"
else
  : "${APPLE_DEVELOPMENT_TEAM:?Set APPLE_DEVELOPMENT_TEAM to your Apple team ID}"
  URL=$(/usr/libexec/PlistBuddy -c 'Print :NattuServerURL' "$ROOT/Resources/Info.plist")
  if [[ -z "$URL" ]]; then echo "Configure NATTU_SERVER_URL before archiving a release." >&2; exit 1; fi
  python3 - "$URL" <<'PY'
import json, sys, urllib.request
from urllib.parse import urlsplit
u = urlsplit(sys.argv[1]); host = (u.hostname or '').lower().rstrip('.')
if u.scheme != 'https' or not host or u.username or u.password or host in ('localhost','127.0.0.1','::1') or host.endswith(('.e2b.app','.e2b.dev','.localhost')):
    raise SystemExit('Release requires a public HTTPS backend, not a local or sandbox address.')
try:
    with urllib.request.urlopen(sys.argv[1].rstrip('/') + '/api/health', timeout=15) as response:
        if json.load(response).get('ok') is not True:
            raise ValueError('Backend healthcheck did not return ok=true')
except Exception as error:
    raise SystemExit('Cannot archive with an unavailable backend: ' + str(error))
print('Public backend healthcheck passed.')
PY
  xcodebuild -project "$ROOT/NattuVandi.xcodeproj" -scheme NattuVandi \
    -configuration Release -destination 'generic/platform=iOS' \
    -archivePath "$ROOT/build/NattuVandi.xcarchive" \
    DEVELOPMENT_TEAM="$APPLE_DEVELOPMENT_TEAM" \
    PRODUCT_BUNDLE_IDENTIFIER="${IOS_BUNDLE_ID:-in.nandibazar.nattuvandi}" \
    -allowProvisioningUpdates archive
  echo "Archive created. Open it in Xcode Organizer and use Distribute App for TestFlight/App Store."
  open "$ROOT/build/NattuVandi.xcarchive"
fi
