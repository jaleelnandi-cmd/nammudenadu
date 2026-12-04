#!/usr/bin/env bash
# Build a debug-signed Android APK using only the JDK and Android SDK tools.
# Run from any directory: bash android-apk/build.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/android-apk"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "$SDK" || ! -f "$SDK/platforms/android-35/android.jar" ]]; then
  echo "Missing Android SDK Platform 35. Set ANDROID_HOME to your SDK directory." >&2
  exit 1
fi
if [[ -z "${JAVA_HOME:-}" || ! -x "$JAVA_HOME/bin/javac" ]]; then
  echo "Missing JDK. Set JAVA_HOME to your JDK 17+ directory." >&2
  exit 1
fi
export PATH="$JAVA_HOME/bin:$PATH"
TOOLS="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-35/android.jar"
for tool in aapt2 d8 zipalign apksigner; do
  if [[ ! -x "$TOOLS/$tool" ]]; then echo "Missing $TOOLS/$tool" >&2; exit 1; fi
done

OUT="$APP/.build"
mkdir -p "$OUT/classes" "$OUT/dex" "$ROOT/public/downloads"
rm -rf "$OUT/classes"/* "$OUT/dex"/*

# The app icon is a crop of the same lighthouse/auto artwork used in the UI.
if [[ ! -f "$APP/res/drawable-nodpi/launcher.png" ]]; then
  if command -v convert >/dev/null 2>&1; then
    mkdir -p "$APP/res/drawable-nodpi"
    convert "$ROOT/public/images/hero-bg.png" -resize 192x192^ -gravity center \
      -extent 192x192 "$APP/res/drawable-nodpi/launcher.png"
  else
    echo "Missing launcher icon. Install ImageMagick 'convert'." >&2
    exit 1
  fi
fi

"$TOOLS/aapt2" compile --dir "$APP/res" -o "$OUT/resources.zip"
"$TOOLS/aapt2" link -o "$OUT/unsigned.apk" --manifest "$APP/AndroidManifest.xml" \
  -I "$PLATFORM" --min-sdk-version 24 --target-sdk-version 28 \
  "$OUT/resources.zip"

"$JAVA_HOME/bin/javac" -encoding UTF-8 -source 8 -target 8 -cp "$PLATFORM" \
  -d "$OUT/classes" "$APP/src/in/nandibazar/nattuvandi/MainActivity.java"
"$TOOLS/d8" --min-api 24 --lib "$PLATFORM" --output "$OUT/dex" \
  "$OUT/classes/in/nandibazar/nattuvandi/"*.class
(
  cd "$OUT/dex"
  zip -q -u "$OUT/unsigned.apk" classes.dex
)
"$TOOLS/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

# Generate a disposable debug key if one is not already present.
# For Play Store / production replace this with a private release signing key.
KEYSTORE="${ANDROID_KEYSTORE:-$OUT/test-signing.keystore}"
if [[ ! -f "$KEYSTORE" ]]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -noprompt -keystore "$KEYSTORE" \
    -storepass android -keypass android -alias androiddebugkey \
    -keyalg RSA -keysize 3072 -validity 3650 \
    -dname 'CN=Nattu Vandi Test Build,O=Nandi Bazar,C=IN' >/dev/null 2>&1
fi
APK="$ROOT/public/downloads/nattu-vandi-test.apk"
"$TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-key-alias androiddebugkey \
  --ks-pass pass:android --key-pass pass:android --out "$APK" "$OUT/aligned.apk"
"$TOOLS/apksigner" verify --verbose "$APK" | head -12
printf '\nAPK ready: %s\n' "$APK"
ls -lh "$APK"
