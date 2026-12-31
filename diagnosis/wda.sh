#!/bin/bash
set -eu
id="$1"
device="$2"
out="$3"
export TEST_RUNNER_USE_PORT=8286 TEST_RUNNER_USE_IP=127.0.0.1 TEST_RUNNER_MJPEG_SERVER_PORT=9386
xcodebuild -project "$PWD/latest/package/WebDriverAgent.xcodeproj" -scheme WebDriverAgentRunner -destination "id=$id" -derivedDataPath "$PWD/probe-build" -only-testing:WebDriverAgentRunner/UITestingUITests/testRunner test-without-building >"$out.log" 2>&1 &
pid=$!
trap 'kill -INT "$pid" 2>/dev/null || true' EXIT
for i in {1..60};do
 kill -0 "$pid"
 if curl -sf http://127.0.0.1:8286/status > "$out-status.json";then break;fi
 sleep 1
done
grep -q '17.8.1' "$out-status.json"
echo "$id" >"$device.id"
MT_PROBE=1 OUT="$out" N=5 ONLY=swap node bench.mjs "$device/appium" > "$out-mcp.log" 2>&1
