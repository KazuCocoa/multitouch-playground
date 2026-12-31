#!/bin/bash
set -eu
dir=$(cd "$(dirname "$0")" && pwd)
p="$PWD/latest/package"
cp "$dir/Trace.h" "$p/WebDriverAgentRunner/"
cp "$dir/Trace.h" "$p/WebDriverAgentLib/Utilities/"
if ! grep -q MTDirect "$p/WebDriverAgentRunner/UITestingUITests.m";then
 cat "$dir/Direct.m" >> "$p/WebDriverAgentRunner/UITestingUITests.m"
 sed -i '' '/^+ (BOOL)synthesizeEventWithRecord:/,+1 { /^{$/a\
  TraceRecord(record,@"wda");
 }' "$p/WebDriverAgentLib/Utilities/FBXCTestDaemonsProxy.m"
 sed -i '' '/^@implementation FBXCTestDaemonsProxy/i\
#import "Trace.h"
 ' "$p/WebDriverAgentLib/Utilities/FBXCTestDaemonsProxy.m"
fi
xcodebuild -project "$p/WebDriverAgent.xcodeproj" -scheme WebDriverAgentRunner -destination "id=$1" -derivedDataPath "$PWD/probe-build" -only-testing:WebDriverAgentRunner/MTDirect/testContacts test >"$2.log" 2>&1
cp "$(xcrun simctl get_app_container "$1" lab.touch.Keys data)/Documents/events.ndjson" "$2.ndjson"
