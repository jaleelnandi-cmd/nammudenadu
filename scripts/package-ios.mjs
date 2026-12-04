import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";

const require = createRequire(import.meta.url);
const xcode = require("xcode");
const projectPath = "ios-app/NattuVandi.xcodeproj/project.pbxproj";
const project = xcode.project(projectPath);
project.parseSync();
const target = project.getFirstTarget();
assert(target && target.firstTarget.name === "NattuVandi", "Expected a NattuVandi iOS app target");

// Explicit allowlist: never package .env files, user data, archives, provisioning
// profiles, keychains, API keys, private keys, or Xcode's per-user settings.
const relative = [
  "README.md", "build-ios.sh", "Sources/NattuVandiApp.swift", "Sources/BrowserModel.swift", "Sources/RootView.swift",
  "Resources/Info.plist", "Resources/PrivacyInfo.xcprivacy", "Resources/Assets.xcassets/Contents.json",
  "Resources/Assets.xcassets/AppIcon.appiconset/Contents.json", "Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png",
  "Resources/Assets.xcassets/Brandmark.imageset/Contents.json", "Resources/Assets.xcassets/Brandmark.imageset/Brandmark.png",
  "NattuVandi.xcodeproj/project.pbxproj", "NattuVandi.xcodeproj/project.xcworkspace/contents.xcworkspacedata",
  "NattuVandi.xcodeproj/xcshareddata/xcschemes/NattuVandi.xcscheme",
];
const files = relative.map((name) => `ios-app/${name}`);
for (const path of files) {
  assert(existsSync(path), `Missing iOS project file: ${path}`);
  if (path.endsWith(".json")) JSON.parse(readFileSync(path, "utf8"));
}
const check = spawnSync("python3", ["-c", `
import plistlib, xml.etree.ElementTree as ET
for path in ['ios-app/Resources/Info.plist','ios-app/Resources/PrivacyInfo.xcprivacy']:
    with open(path, 'rb') as f: plistlib.load(f)
for path in ['ios-app/NattuVandi.xcodeproj/project.xcworkspace/contents.xcworkspacedata','ios-app/NattuVandi.xcodeproj/xcshareddata/xcschemes/NattuVandi.xcscheme']:
    ET.parse(path)
print('Plist and scheme XML validation passed')
`], { encoding: "utf8" });
assert.equal(check.status, 0, check.stderr);
process.stdout.write(check.stdout);
mkdirSync("public/downloads", { recursive: true });
const output = "public/downloads/nattu-vandi-ios-source.zip";
rmSync(output, { force: true });
const zip = spawnSync("zip", ["-q", "-X", output, ...files], { encoding: "utf8" });
assert.equal(zip.status, 0, zip.stderr);
console.log(`Xcode project parsed; ${files.length} allowlisted source/resource files packaged (${Math.ceil(statSync(output).size / 1024)} KB).`);
console.log(`Ready: ${output}`);
console.log("Native compilation/signing has NOT run: macOS + Xcode are required.");
