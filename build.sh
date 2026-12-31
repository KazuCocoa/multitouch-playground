#!/bin/bash
set -eu
mkdir -p Keys.app
cat >Keys.app/Info.plist <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>lab.touch.Keys</string>
<key>CFBundleExecutable</key><string>Keys</string>
<key>CFBundleName</key><string>Keys</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>MinimumOSVersion</key><string>17.0</string>
<key>UIApplicationSceneManifest</key><dict><key>UIApplicationSupportsMultipleScenes</key><false/></dict>
<key>UILaunchScreen</key><dict/>
<key>UIDeviceFamily</key><array><integer>1</integer><integer>2</integer></array>
</dict></plist>
PLIST
xcrun --sdk iphonesimulator swiftc -target $(uname -m)-apple-ios17.0-simulator -sdk "$(xcrun --sdk iphonesimulator --show-sdk-path)" main.swift -o Keys.app/Keys
codesign -fs - Keys.app
for id;do xcrun simctl install "$id" Keys.app; xcrun simctl launch "$id" lab.touch.Keys;done
