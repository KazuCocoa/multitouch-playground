#!/bin/bash
# Run from the repository root after npm ci, with gh authenticated.
set -euo pipefail
sha=49cd08a9d635feca269fbfb0c10232080226cf2f
root=$PWD
out=$(mktemp -d "$root/runs-403-XXXXXX")
id='' server='' runner=''
cleanup(){
 set +e
 if [[ -n "$server" ]];then kill "$server";fi
 if [[ -n "$runner" ]];then kill -INT "$runner";fi
 if [[ -n "$id" ]];then xcrun simctl shutdown "$id";xcrun simctl delete "$id";fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM
for port in 48761 8286 9386;do
 if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null;then echo "Port in use: $port";exit 1;fi
done
node_modules/.bin/appium server --address 127.0.0.1 --port 48761 >"$out/server.log" 2>&1 &
server=$!
cp bench.mjs client.mjs build.sh main.swift score.py "$out/"
cd "$out"
ln -s "$root/node_modules" node_modules
mkdir src
gh api "repos/appium/appium-ios/tarball/$sha" > source.tar.gz
tar xzf source.tar.gz --strip-components=1 -C src
p=src/packages/webdriveragent
f="$p/WebDriverAgentLib/Utilities/FBW3CActionsSynthesizer.m"
sed -i '' '/^  if (stream) {$/i\
  NSLog(@"MT403 route=%@ paths=%lu", stream ? @"Recap" : @"ordinary", (unsigned long)record.eventPaths.count);
' "$f"
id=$(xcrun simctl create MT-Stack com.apple.CoreSimulator.SimDeviceType.iPad-Air-11-inch-M3 com.apple.CoreSimulator.SimRuntime.iOS-26-5)
echo "$id" >iPad-Air-11-inch-M3.id
xcrun simctl bootstatus "$id" -b
bash build.sh "$id"
export TEST_RUNNER_USE_PORT=8286 TEST_RUNNER_USE_IP=127.0.0.1 TEST_RUNNER_MJPEG_SERVER_PORT=9386
xcodebuild -project "$p/WebDriverAgent.xcodeproj" -scheme WebDriverAgentRunner -destination "id=$id" -derivedDataPath "$PWD/dd" -only-testing:WebDriverAgentRunner/UITestingUITests/testRunner test > build.log 2>&1 &
runner=$!
for i in {1..150};do
 kill -0 "$runner"
 if curl -sf http://127.0.0.1:8286/status >status.json;then break;fi
 sleep 1
done
grep -q '17.8.0' status.json
for mode in run keep;do
 if [[ "$mode" == run ]];then export MT_EXPLICIT_ZERO=1;else export MT_EXPLICIT_ZERO=0;fi
 for order in 1 0;do
  d="$mode$order"
  MT_PROBE=1 MT_ORIGINAL="$order" OUT="$d" N=5 ONLY=swap node bench.mjs iPad-Air-11-inch-M3/appium
  python3 score.py "$d"
  cat "$d/summary.csv"
 done
done
grep MT403 build.log |sed 's/^.*MT403 //' >routes.txt
echo "$out"
